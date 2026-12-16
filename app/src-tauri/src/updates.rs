use std::{
    fs,
    path::{Path, PathBuf},
    time::Duration,
};

use atlasforge_core::{engine_snapshot as snapshot, installed_engine_dir as engine_dir, EngineHandle};
use reqwest::{header::RANGE, Client, StatusCode};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{async_runtime::Mutex, AppHandle, Emitter, State};
use tauri_plugin_updater::{Update, UpdaterExt};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

pub fn app_dir() -> PathBuf {
    std::env::current_exe()
        .expect("could not locate Atlasforge")
        .parent()
        .expect("missing application directory")
        .into()
}

fn prune_updates(root: &Path, current: &semver::Version) -> Result<()> {
    let updates = root.join("atlasforge-updates");
    if !updates.is_dir() {
        return Ok(());
    }
    for entry in fs::read_dir(updates)? {
        let entry = entry?;
        if !entry.file_type()?.is_dir() {
            continue;
        }
        let Ok(version) = semver::Version::parse(&entry.file_name().to_string_lossy()) else {
            continue;
        };
        let dir = entry.path();
        if version <= *current && dir.join("update.exe").is_file() {
            fs::remove_file(dir.join("update.exe"))?;
        }
        if version < *current && dir.join("pob2/src/HeadlessWrapper.lua").is_file() {
            fs::remove_dir_all(dir.join("pob2"))?;
            fs::remove_dir(dir)?;
        }
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Entry {
    path: String,
    hash: String,
    offset: u64,
    size: u64,
    length: usize,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Manifest {
    version: String,
    app_hash: String,
    app_size: u64,
    files: Vec<Entry>,
}

#[derive(Serialize, specta::Type)]
pub struct Offer {
    version: String,
    app_bytes: u64,
    engine_bytes: u64,
    ready: bool,
}

struct Plan {
    update: Update,
    manifest: Manifest,
    source: PathBuf,
    changed: Vec<bool>,
    ready: Option<Vec<u8>>,
}

#[derive(Default)]
pub struct Updates(Mutex<Option<Plan>>);

fn hash(data: &[u8]) -> String {
    use std::fmt::Write;
    let mut out = String::with_capacity(64);
    for byte in Sha256::digest(data) {
        write!(&mut out, "{byte:02x}").expect("writing to a string");
    }
    out
}

fn matches(path: &Path, file: &Entry) -> Result<bool> {
    match fs::read(path) {
        Ok(data) => Ok(hash(&data) == file.hash),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(e.into()),
    }
}

impl Manifest {
    fn verified(update: &Update, bytes: &[u8]) -> Result<Self> {
        let mut signed_index = update.clone();
        signed_index.signature = update.raw_json["engine_signature"]
            .as_str()
            .ok_or("Missing game data signature")?
            .into();
        signed_index.verify(bytes)?;
        let manifest: Self = serde_json::from_slice(bytes)?;
        if manifest.version != update.version {
            return Err("App and engine releases differ".into());
        }
        Ok(manifest)
    }

    fn changes(&self, source: &Path) -> Result<Vec<bool>> {
        let mut offset = 0;
        let mut paths = std::collections::HashSet::new();
        let mut changes = Vec::new();
        for file in &self.files {
            if file
                .path
                .split('/')
                .any(|p| matches!(p, "" | "." | "..") || p.contains(['\\', ':']))
                || !paths.insert(file.path.to_lowercase())
                || file.offset != offset
                || file.size == 0
            {
                return Err("Invalid game data index".into());
            }
            offset = offset.checked_add(file.size).ok_or("Invalid pack length")?;
            changes.push(!matches(&source.join(&file.path), file)?);
        }
        if !paths.contains("src/headlesswrapper.lua") || !paths.contains("runtime/lua/dkjson.lua") {
            return Err("Incomplete game data index".into());
        }
        Ok(changes)
    }

    fn ranges(&self, changed: &[bool]) -> Vec<std::ops::Range<usize>> {
        let mut ranges: Vec<std::ops::Range<usize>> = Vec::new();
        for (i, &download) in changed.iter().enumerate() {
            if !download {
                continue;
            }
            if let Some(last) = ranges.last_mut().filter(|last| {
                last.end == i
                    && self.files[i].offset - self.files[last.start].offset < 8 * 1024 * 1024
            }) {
                last.end += 1;
            } else {
                ranges.push(i..i + 1);
            }
        }
        ranges
    }
}

fn unpack(dir: &Path, entries: &[Entry], bytes: &[u8]) -> Result<()> {
    for entry in entries {
        let start = (entry.offset - entries[0].offset) as usize;
        let encoded = bytes
            .get(start..start + entry.size as usize)
            .ok_or("Incomplete download")?;
        let data = zstd::bulk::decompress(encoded, entry.length)?;
        if data.len() != entry.length || hash(&data) != entry.hash {
            return Err("Game data verification failed".into());
        }
        fs::write(dir.join(&entry.path), data)?;
    }
    Ok(())
}

fn client() -> Result<Client> {
    Ok(Client::builder()
        .user_agent("Atlasforge")
        .https_only(true)
        .timeout(Duration::from_secs(120))
        .build()?)
}

impl Plan {
    async fn check(app: &AppHandle) -> Result<Option<Self>> {
        let root = app_dir();
        if cfg!(dev) || !root.join("uninstall.exe").is_file() {
            return Err("In-app updates require the installed Windows edition.".into());
        }
        if let Err(error) = prune_updates(&root, &app.package_info().version) {
            eprintln!("Could not clear previous Atlasforge updates: {error}");
        }
        let Some(update) = app
            .updater_builder()
            .timeout(Duration::from_secs(120))
            .build()?
            .check()
            .await?
        else {
            return Ok(None);
        };
        let version = semver::Version::parse(&update.version)?;
        let feed = &app.config().plugins.0["updater"]["endpoints"][0];
        let base = feed
            .as_str()
            .and_then(|s| s.strip_suffix("latest/download/latest.json"))
            .ok_or("Invalid release endpoint")?;
        if update.download_url.as_str() != format!("{base}download/v{version}/update.exe") {
            return Err("Unexpected update location".into());
        }
        let bytes = client()?
            .get(update.download_url.join("engine.json")?)
            .send()
            .await?
            .error_for_status()?
            .bytes()
            .await?;
        let manifest = Manifest::verified(&update, &bytes)?;
        let source = engine_dir(&root);
        let changed = manifest.changes(&source)?;
        let mut plan = Plan {
            update,
            manifest,
            source,
            changed,
            ready: None,
        };
        let cache = plan.target().with_file_name("update.exe");
        if cache.is_file() {
            let bytes = fs::read(cache)?;
            if hash(&bytes) == plan.manifest.app_hash
                && !plan.manifest.changes(&plan.target())?.contains(&true)
            {
                plan.update.verify(&bytes)?;
                plan.ready = Some(bytes);
            }
        }
        Ok(Some(plan))
    }

    fn target(&self) -> PathBuf {
        snapshot(&app_dir(), &self.update.version)
    }

    fn offer(&self) -> Offer {
        Offer {
            version: self.update.version.clone(),
            app_bytes: self.manifest.app_size,
            engine_bytes: self
                .manifest
                .files
                .iter()
                .zip(&self.changed)
                .filter_map(|(file, &changed)| changed.then_some(file.size))
                .sum(),
            ready: self.ready.is_some(),
        }
    }

    async fn download(&mut self, app: &AppHandle) -> Result<()> {
        let mut received = 0u64;
        let mut report = |size| {
            received += size;
            if let Err(e) = app.emit("update-progress", received) {
                eprintln!("{e}");
            }
        };
        let binary = self.update.download(|n, _| report(n as u64), || {}).await?;
        if hash(&binary) != self.manifest.app_hash {
            return Err("Installer and game data do not match".into());
        }
        let target = self.target();
        let parent = target.parent().ok_or("Invalid staging directory")?;
        fs::create_dir_all(parent)?;
        let stage = tempfile::tempdir_in(parent)?;
        for (entry, &changed) in self.manifest.files.iter().zip(&self.changed) {
            let path = stage.path().join(&entry.path);
            fs::create_dir_all(path.parent().ok_or("Invalid game data path")?)?;
            if !changed {
                let from = self.source.join(&entry.path);
                fs::hard_link(&from, &path).or_else(|_| fs::copy(&from, &path).map(|_| ()))?;
            }
        }
        let client = client()?;
        let url = self.update.download_url.join("engine.pack")?;
        for range in self.manifest.ranges(&self.changed) {
            let entries = &self.manifest.files[range];
            let first = entries[0].offset;
            let last = &entries[entries.len() - 1];
            let end = last.offset + last.size;
            let response = client
                .get(url.clone())
                .header(RANGE, format!("bytes={first}-{}", end - 1))
                .send()
                .await?
                .error_for_status()?;
            if response.status() != StatusCode::PARTIAL_CONTENT {
                return Err("The download server did not honor the requested file range".into());
            }
            let bytes = response.bytes().await?;
            unpack(stage.path(), entries, &bytes)?;
            report(end - first);
        }
        if self.manifest.changes(stage.path())?.contains(&true) {
            return Err("Game files changed during the update. Check for updates again.".into());
        }
        if target.exists() {
            fs::remove_dir_all(&target)?;
        }
        fs::rename(stage.path(), target.as_path())?;
        fs::write(parent.join("update.exe"), &binary)?;
        self.ready = Some(binary);
        Ok(())
    }
}

#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    updates: State<'_, Updates>,
) -> std::result::Result<Option<Offer>, String> {
    let mut slot = updates.0.lock().await;
    *slot = Plan::check(&app).await.map_err(|e| e.to_string())?;
    Ok(slot.as_ref().map(Plan::offer))
}

#[tauri::command]
pub async fn download_update(
    updates: State<'_, Updates>,
    app: AppHandle,
) -> std::result::Result<(), String> {
    let mut slot = updates.0.lock().await;
    let plan = slot.as_mut().ok_or("Check for updates first")?;
    plan.download(&app).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn install_update(
    updates: State<'_, Updates>,
    engine: State<'_, EngineHandle>,
) -> std::result::Result<(), String> {
    let slot = updates.0.lock().await;
    let plan = slot.as_ref().ok_or("Check for updates first")?;
    let bytes = plan.ready.as_ref().ok_or("Download the update first")?;
    if plan
        .manifest
        .changes(&plan.target())
        .map_err(|e| e.to_string())?
        .contains(&true)
    {
        return Err("The staged game files failed verification".into());
    }
    let server = super::mcp_path();
    if server.is_file() {
        fs::OpenOptions::new().write(true).open(server)
            .map_err(|error| format!("Close any assistants using Atlasforge and retry the update. The MCP server could not be replaced ({error})."))?;
    }
    // Edits autosave on the engine thread. Drain queued work before NSIS exits the process.
    super::run(&engine, |_| Ok(())).await?;
    plan.update
        .clone()
        .restart_after_install(true)
        .install(bytes)
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests;

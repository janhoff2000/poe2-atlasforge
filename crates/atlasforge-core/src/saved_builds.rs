use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::Serialize;

use crate::Result;

#[derive(Debug, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct BuildLibrary {
    pub source: String,
    pub dir: PathBuf,
    pub builds: Vec<SavedBuild>,
    pub error: Option<String>,
}

impl BuildLibrary {
    pub fn listed_file(&self, path: &Path, modified: Option<u64>) -> Option<&Path> {
        self.builds.iter()
            .find(|build| build.path == path && build.modified == modified)
            .map(|build| build.path.as_path())
    }
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SavedBuild {
    /// File name without `.xml`, which PoB uses as the build's name.
    pub name: String,
    /// Subfolder inside the build folder, with `/` separators. Empty for the top level.
    pub folder: String,
    pub path: PathBuf,
    pub level: Option<u32>,
    pub class_name: Option<String>,
    /// `None` when the build has no ascendancy yet (PoB saves `"None"`).
    pub ascendancy: Option<String>,
    /// Last change, in seconds since the Unix epoch.
    pub modified: Option<u64>,
}

/// The folder where the installed Path of Building (PoE2) saves builds: the `buildPath` set in
/// its options, or `Documents\Path of Building (PoE2)\Builds`. `None` if PoB has never run.
pub fn pob_build_dir() -> Option<PathBuf> {
    let dir = pob_path(&dirs::document_dir()?);
    dir.is_dir().then_some(dir)
}

fn pob_path(documents: &Path) -> PathBuf {
    let user_dir = documents.join("Path of Building (PoE2)");
    fs::read_to_string(user_dir.join("Settings.xml"))
        .ok()
        .and_then(|settings| {
            let misc = settings.find("<Misc ").map(|start| &settings[start..])?;
            attribute(&misc[..misc.find('>')?], "buildPath")
        })
        .filter(|path| !path.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| user_dir.join("Builds"))
}

pub fn build_libraries() -> Result<Vec<BuildLibrary>> {
    let documents = dirs::document_dir().ok_or_else(|| crate::Error::Io("Could not locate the Documents folder".into()))?;
    Ok(libraries_in(&documents))
}

fn libraries_in(documents: &Path) -> Vec<BuildLibrary> {
    // Keep the original library path so upgrades find existing builds.
    let atlas = documents.join("Atlasforge").join("Builds");
    let pob = pob_path(documents);
    let created = fs::create_dir_all(&atlas);
    let mut libraries = vec![library("Wraeforge", atlas, created)];
    let exists = pob.try_exists();
    if matches!(exists, Ok(false)) {
        return libraries;
    }
    let own = &libraries[0];
    let atlas_root = own.dir.canonicalize();
    let pob_root = pob.canonicalize();
    if let (Ok(atlas), Ok(pob)) = (&atlas_root, &pob_root) {
        if own.error.is_none() && pob.starts_with(atlas) {
            return libraries;
        }
    }
    let mut other = library("Path of Building", pob, exists.map(|_| ()));
    if let (Ok(atlas), Ok(pob)) = (atlas_root, pob_root) {
        if let Ok(relative) = atlas.strip_prefix(pob) {
            let overlap = other.dir.join(relative);
            other.builds.retain(|build| !build.path.starts_with(&overlap));
        }
    }
    libraries.push(other);
    libraries
}

fn library(source: &str, dir: PathBuf, ready: std::io::Result<()>) -> BuildLibrary {
    let result = ready.map_err(crate::Error::from).and_then(|_| list_saved_builds(&dir));
    let (builds, error) = match result {
        Ok(builds) => (builds, None),
        Err(error) => (Vec::new(), Some(error.to_string())),
    };
    BuildLibrary { source: source.into(), dir, builds, error }
}

/// Every build in `dir` and its subfolders, sorted by folder, then name.
pub fn list_saved_builds(dir: &Path) -> Result<Vec<SavedBuild>> {
    let mut builds = Vec::new();
    collect(dir, "", &mut builds)?;
    builds.sort_by_cached_key(|b| (b.folder.to_lowercase(), b.name.to_lowercase()));
    Ok(builds)
}

fn collect(dir: &Path, folder: &str, builds: &mut Vec<SavedBuild>) -> Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let file_name = entry.file_name().to_string_lossy().into_owned();
        let kind = entry.file_type()?;
        if kind.is_dir() {
            let sub = if folder.is_empty() { file_name } else { format!("{folder}/{file_name}") };
            collect(&path, &sub, builds)?;
        } else if kind.is_file() && path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("xml")) {
            if let Some(tag) = read_build_tag(&path) {
                builds.push(read_build(path, &tag, folder));
            }
        }
    }
    Ok(())
}

fn read_build(path: PathBuf, tag: &str, folder: &str) -> SavedBuild {
    let modified = fs::metadata(&path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs());
    SavedBuild {
        name: path.file_stem().unwrap_or_default().to_string_lossy().into_owned(),
        folder: folder.to_owned(),
        level: attribute(tag, "level").and_then(|v| v.parse().ok()),
        class_name: attribute(tag, "className"),
        ascendancy: attribute(tag, "ascendClassName").filter(|a| a != "None"),
        modified,
        path,
    }
}

/// The `<Build ...>` start tag, searched in the first 2 KiB as PoB's build list does.
fn read_build_tag(path: &Path) -> Option<String> {
    let mut head = Vec::with_capacity(2048);
    fs::File::open(path).ok()?.take(2048).read_to_end(&mut head).ok()?;
    let head = String::from_utf8_lossy(&head);
    let start = head.find("<Build ")?;
    let end = start + head[start..].find('>')?;
    Some(head[start..end].to_owned())
}

fn attribute(tag: &str, name: &str) -> Option<String> {
    let needle = format!(" {name}=\"");
    let start = tag.find(&needle)? + needle.len();
    let value = &tag[start..start + tag[start..].find('"')?];
    Some(
        value
            .replace("&quot;", "\"")
            .replace("&apos;", "'")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&amp;", "&"),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_attributes_from_a_start_tag() {
        let tag = r#"<Build level="92" className="Duelist" ascendClassName="None" bandit="&quot;x&amp;y&quot;""#;
        assert_eq!(attribute(tag, "level").as_deref(), Some("92"));
        assert_eq!(attribute(tag, "className").as_deref(), Some("Duelist"));
        assert_eq!(attribute(tag, "bandit").as_deref(), Some("\"x&y\""));
        assert_eq!(attribute(tag, "Name"), None);
    }

    #[test]
    fn discovers_both_libraries_and_respects_pob_settings() {
        let docs = std::env::temp_dir().join(format!("atlasforge-libraries-{}", std::process::id()));
        let atlas = docs.join("Atlasforge/Builds");
        let pob = docs.join("Path of Building (PoE2)");
        let initial = libraries_in(&docs);
        assert_eq!(initial.len(), 1);
        assert_eq!(initial[0].source, "Wraeforge");
        assert!(atlas.is_dir());
        fs::create_dir_all(pob.join("Builds")).unwrap();
        fs::write(atlas.join("Same.XML"), "<Build level=\"1\"/>").unwrap();
        fs::write(pob.join("Builds/Same.xml"), "<Build level=\"2\"/>").unwrap();
        let both = libraries_in(&docs);
        assert_eq!(both[0].builds[0].level, Some(1));
        assert_eq!(both[1].builds[0].level, Some(2));
        let file = &both[0].builds[0];
        assert_eq!(both[0].listed_file(&file.path, file.modified), Some(file.path.as_path()));
        assert!(both[1].listed_file(&file.path, file.modified).is_none());
        assert!(both[0].listed_file(&file.path, Some(0)).is_none());
        assert!(both[0].listed_file(&atlas.join("../Settings.xml"), file.modified).is_none());
        let configure = |dir: &Path| {
            fs::write(pob.join("Settings.xml"), format!(r#"<Misc buildPath="{}"/>"#, dir.display())).unwrap();
        };
        configure(&atlas);
        assert_eq!(libraries_in(&docs).len(), 1);
        let custom = docs.join("Custom");
        fs::create_dir_all(&custom).unwrap();
        fs::write(custom.join("Another.xml"), "<Build level=\"3\"/>").unwrap();
        configure(&custom);
        assert_eq!(libraries_in(&docs)[1].builds[0].name, "Another");
        configure(&custom.join("Another.xml"));
        let partial = libraries_in(&docs);
        assert!(partial[1].error.is_some());
        assert_eq!(partial[0].builds.len(), 1);
        fs::remove_dir_all(docs).unwrap();
    }

    #[test]
    fn lists_builds_with_folders_and_headers() {
        let dir = std::env::temp_dir().join(format!("atlasforge-saved-builds-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("Leagues")).unwrap();
        fs::write(
            dir.join("Leagues").join("Knight.xml"),
            r#"<?xml version="1.0"?><PathOfBuilding2><Build level="92" className="Duelist" ascendClassName="Knight">"#,
        )
        .unwrap();
        fs::write(dir.join("fresh.xml"), r#"<PathOfBuilding2><Build level="1" className="Witch" ascendClassName="None">"#).unwrap();
        fs::write(dir.join("notes.txt"), "not a build").unwrap();
        fs::write(dir.join("Settings.xml"), "<PathOfBuilding2><Misc /></PathOfBuilding2>").unwrap();

        let builds = list_saved_builds(&dir).unwrap();
        fs::remove_dir_all(&dir).unwrap();

        let summary: Vec<_> = builds
            .iter()
            .map(|b| (b.folder.as_str(), b.name.as_str(), b.level, b.ascendancy.as_deref()))
            .collect();
        assert_eq!(summary, [("", "fresh", Some(1), None), ("Leagues", "Knight", Some(92), Some("Knight"))]);
    }
}

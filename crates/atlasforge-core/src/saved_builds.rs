use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::Serialize;

use crate::Result;

/// A build file in Path of Building's build folder, described the way PoB's build list shows it.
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
    let user_dir = dirs::document_dir()?.join("Path of Building (PoE2)");
    let dir = fs::read_to_string(user_dir.join("Settings.xml"))
        .ok()
        .and_then(|settings| {
            let misc = settings.find("<Misc ").map(|start| &settings[start..])?;
            attribute(&misc[..misc.find('>')?], "buildPath")
        })
        .map(PathBuf::from)
        .unwrap_or_else(|| user_dir.join("Builds"));
    dir.is_dir().then_some(dir)
}

/// Every build in `dir` and its subfolders, sorted by folder, then name.
pub fn list_saved_builds(dir: &Path) -> Result<Vec<SavedBuild>> {
    let mut builds = Vec::new();
    collect(dir, "", &mut builds)?;
    builds.sort_by_cached_key(|b| (b.folder.to_lowercase(), b.name.to_lowercase()));
    Ok(builds)
}

fn collect(dir: &Path, folder: &str, builds: &mut Vec<SavedBuild>) -> Result<()> {
    for entry in fs::read_dir(dir)?.flatten() {
        let path = entry.path();
        let file_name = entry.file_name().to_string_lossy().into_owned();
        let Ok(kind) = entry.file_type() else { continue };
        if kind.is_dir() {
            let sub = if folder.is_empty() { file_name } else { format!("{folder}/{file_name}") };
            collect(&path, &sub, builds)?;
        } else if let Some(name) = file_name.strip_suffix(".xml") {
            builds.push(read_build(path.clone(), name, folder));
        }
    }
    Ok(())
}

fn read_build(path: PathBuf, name: &str, folder: &str) -> SavedBuild {
    let modified = fs::metadata(&path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs());
    let tag = read_build_tag(&path).unwrap_or_default();
    SavedBuild {
        name: name.to_owned(),
        folder: folder.to_owned(),
        level: attribute(&tag, "level").and_then(|v| v.parse().ok()),
        class_name: attribute(&tag, "className"),
        ascendancy: attribute(&tag, "ascendClassName").filter(|a| a != "None"),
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

        let builds = list_saved_builds(&dir).unwrap();
        fs::remove_dir_all(&dir).unwrap();

        let summary: Vec<_> = builds
            .iter()
            .map(|b| (b.folder.as_str(), b.name.as_str(), b.level, b.ascendancy.as_deref()))
            .collect();
        assert_eq!(summary, [("", "fresh", Some(1), None), ("Leagues", "Knight", Some(92), Some("Knight"))]);
    }
}

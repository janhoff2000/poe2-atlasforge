use serde::{Deserialize, Serialize};
use std::path::PathBuf;

pub(crate) fn planner_directory(documents: Option<PathBuf>, fallback: Option<PathBuf>) -> Option<PathBuf> {
    let mut candidates = [documents, fallback].into_iter().flatten()
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join("My Games").join("Path of Exile 2").join("BuildPlanner"))
        .collect::<Vec<_>>();
    candidates.dedup();
    candidates.into_iter().min_by_key(|dir| {
        if dir.is_dir() {
            0
        } else if dir.parent().is_some_and(|game| game.is_dir()) {
            1
        } else {
            2
        }
    })
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct BuildVariant {
    pub name: String,
    pub first: Option<u32>,
    pub last: Option<u32>,
    pub active: bool,
    pub combined: bool,
    pub tree: u32,
    pub skill: u32,
    pub item: u32,
    pub separate_reason: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum VariantEdit {
    Select { name: String },
    Remove { name: String },
    Add { name: String, copy: bool, first: Option<u32>, last: Option<u32> },
    Create {
        name: String, source: String, tree: bool, items: bool, skills: bool, config: bool,
        first: Option<u32>, last: Option<u32>,
    },
    Update { previous: String, name: String, first: Option<u32>, last: Option<u32> },
}

#[derive(Debug, Deserialize, Serialize, PartialEq, Eq)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum NoteTarget {
    General,
    Node { id: u32 },
    Gem { group: u32, gem: u32 },
    Slot { slot: String },
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct BuildNote {
    pub target: NoteTarget,
    pub label: String,
    pub text: String,
    pub generated: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ExportOptions {
    pub loadouts: Vec<PlannerLoadout>,
    pub sites: Vec<String>,
    pub support: bool,
    pub generated: bool,
    pub trees: Vec<ExportSet>,
    pub skills: Vec<ExportSet>,
    pub items: Vec<ExportSet>,
    pub tree: u32,
    pub skill: u32,
    pub item: u32,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ExportSet {
    pub key: u32,
    pub label: String,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct PlannerLoadout {
    pub name: String,
    pub tree: Option<u32>,
    pub skill: Option<u32>,
    pub item: Option<u32>,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct PlannerStage {
    pub first: u32,
    pub last: u32,
    pub tree: u32,
    pub skill: u32,
    pub item: u32,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct PlannerExport {
    pub guide: bool,
    pub variant: Option<String>,
    pub link: String,
    pub uniques: bool,
    pub stages: Vec<PlannerStage>,
    pub name: String,
    pub author: String,
    pub description: String,
    pub generated: bool,
    pub tree: u32,
    pub skill: u32,
    pub item: u32,
    pub path: String,
    pub all: bool,
}

impl PlannerExport {
    pub(crate) fn validate(&self) -> crate::Result<()> {
        if !self.link.is_empty() && (self.link.contains(char::is_whitespace) ||
            !url::Url::parse(&self.link).is_ok_and(|url| {
                matches!(url.scheme(), "http" | "https") && url.has_host()
                    && url.username().is_empty() && url.password().is_none()
            })) {
            return Err(crate::Error::BuildCode("Enter an HTTP or HTTPS guide URL without credentials.".into()));
        }
        if self.all && !self.stages.is_empty() {
            return Err(crate::Error::BuildCode("Export progression as a single file.".into()));
        }
        let mut previous = None;
        for stage in &self.stages {
            if stage.first > stage.last || stage.last > 100 || previous.is_some_and(|end| stage.first <= end) {
                return Err(crate::Error::BuildCode("Choose ordered, non-overlapping level ranges from 0 to 100.".into()));
            }
            previous = Some(stage.last);
        }
        Ok(())
    }
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlannerFile {
    pub path: String,
    pub contents: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ShareSite {
    pub url: String,
    pub fields: String,
    pub prefix: String,
}

#[cfg(test)]
mod tests {
    use super::planner_directory;
    use std::{fs, path::Path};

    #[test]
    fn planner_prefers_existing_folders_then_windows_documents() -> std::io::Result<()> {
        let root = tempfile::tempdir()?;
        let documents = root.path().join("OneDrive").join("Dokumente");
        let fallback = root.path().join("Documents");
        let relative = Path::new("My Games/Path of Exile 2/BuildPlanner");
        let redirected = documents.join(relative);
        let local = fallback.join(relative);
        let detect = || planner_directory(Some(documents.clone()), Some(fallback.clone())).unwrap();

        assert_eq!(detect(), redirected);
        assert!(!redirected.exists());
        fs::create_dir_all(local.parent().unwrap())?;
        assert_eq!(detect(), local);
        fs::create_dir_all(redirected.parent().unwrap())?;
        assert_eq!(detect(), redirected);
        fs::create_dir_all(&local)?;
        assert_eq!(detect(), local);
        fs::create_dir_all(&redirected)?;
        assert_eq!(detect(), redirected);
        assert_eq!(planner_directory(None, Some(fallback)), Some(local));
        assert_eq!(planner_directory(None, None), None);
        Ok(())
    }
}

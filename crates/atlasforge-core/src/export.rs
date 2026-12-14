use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct ExportOptions {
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
pub struct PlannerExport {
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

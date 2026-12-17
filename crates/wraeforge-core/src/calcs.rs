use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Calculations {
    pub controls: Vec<CalcControl>,
    pub sections: Vec<CalcSection>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CalcControl {
    pub id: String,
    pub label: String,
    pub value: String,
    pub options: Vec<String>,
    pub hints: Vec<String>,
    pub library: Vec<MinionOption>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct MinionOption {
    pub id: String,
    pub name: String,
    pub category: String,
    pub recommended: bool,
    pub selected: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CalcSection {
    pub id: String,
    pub group: u32,
    pub parts: Vec<CalcPart>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CalcPart {
    pub title: String,
    pub summary: String,
    pub collapsed: bool,
    pub rows: Vec<CalcRow>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CalcRow {
    pub label: String,
    pub color: Option<String>,
    pub cells: Vec<CalcCell>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CalcCell {
    pub value: String,
    pub color: Option<String>,
    pub details: Vec<CalcDetail>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CalcDetail {
    pub title: String,
    pub lines: Vec<Vec<crate::ColorRun>>,
    pub columns: Vec<String>,
    pub rows: Vec<Vec<CalcSource>>,
    pub footer: String,
    pub radius: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CalcSource {
    pub text: String,
    pub color: Option<String>,
    pub hint: Option<String>,
    pub item: Option<u32>,
}

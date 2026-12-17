use crate::{Calculations, Configuration, TreeAllocation};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub enum TradePreset {
    Comparable,
    Exact,
    Similar,
    Budget,
}

#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "action", rename_all = "camelCase")]
#[serde(deny_unknown_fields)]
pub enum CompareEdit {
    Read,
    Import { code: String, name: String },
    Saved { path: String, name: String },
    Select { index: u32 },
    Remove,
    Choose { id: String, value: String },
    Config { other: bool, id: String, value: String },
    Calc { other: bool, id: String, value: String },
    CopyConfig,
    CopyItem { slot: String, equip: bool },
    CopyTree { activate: bool },
    UndoTreeCopy,
    Power { metric: u32, categories: Vec<String> },
}

#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Comparison {
    pub undo_tree_copy: Option<String>,
    pub names: Vec<String>,
    pub active: u32,
    pub controls: Vec<CompareControl>,
    pub rows: Vec<CompareRow>,
    pub metrics: Vec<String>,
    pub allocation: Option<TreeAllocation>,
    pub calcs: Vec<Calculations>,
    pub configs: Vec<Configuration>,
}

#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct CompareControl {
    pub id: String,
    pub label: String,
    pub value: String,
    pub options: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct CompareRow {
    pub label: String,
    pub left: String,
    pub right: String,
    pub difference: Option<String>,
    pub gain: Option<bool>,
    pub color: Option<String>,
    pub left_color: Option<String>,
    pub right_color: Option<String>,
    pub slot: Option<String>,
    pub heading: Option<bool>,
}

#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct TradeFilter {
    pub id: String,
    pub label: String,
    pub checked: bool,
    pub enabled: bool,
    pub min: Option<String>,
    pub max: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct TradeSearch {
    pub item_name: String,
    pub statuses: Vec<String>,
    pub filters: Vec<TradeFilter>,
    pub url: String,
}

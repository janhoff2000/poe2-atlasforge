use serde::{Deserialize, Serialize};

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Configuration {
    pub active: u32,
    pub sets: Vec<ConfigSet>,
    pub fields: Vec<ConfigField>,
    pub modifiers: Vec<ModifierGroup>,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ConfigSet {
    pub id: u32,
    pub title: String,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ConfigField {
    pub id: String,
    pub section: String,
    pub group: String,
    pub label: String,
    pub help: String,
    pub kind: String,
    pub value: String,
    pub placeholder: String,
    pub options: Vec<String>,
    pub changed: bool,
    pub for_build: bool,
}

#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ModifierGroup {
    pub title: String,
    pub enabled: bool,
    pub text: String,
}

#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "action", rename_all = "camelCase")]
pub enum ConfigEdit {
    PointBudget { budget: crate::PointBudget },
    AutomaticPoints,
    Set { id: String, value: String },
    Activate { id: u32 },
    Create { title: String },
    Copy { title: String },
    Rename { title: String },
    Delete,
    AddGroup,
    RemoveGroup { index: u32 },
    UpdateGroup { index: u32, group: ModifierGroup },
}

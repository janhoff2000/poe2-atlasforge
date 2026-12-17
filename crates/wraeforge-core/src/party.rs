use serde::{Deserialize, Serialize};

#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "action", rename_all = "camelCase", deny_unknown_fields)]
pub enum PartyEdit {
    Read,
    Options { destination: String, append: bool, advanced: bool },
    Import { code: String },
    Clear,
    Disable,
    Rebuild { changes: Vec<PartyChange> },
}

#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct PartyChange {
    pub id: String,
    pub text: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct Party {
    pub destination: String,
    pub append: bool,
    pub advanced: bool,
    pub disabled: bool,
    pub groups: Vec<PartyGroup>,
}

#[derive(Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct PartyGroup {
    pub id: String,
    pub text: String,
    pub summary: String,
}

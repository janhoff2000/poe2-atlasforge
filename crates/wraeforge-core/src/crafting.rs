use serde::{Deserialize, Serialize};

use crate::ItemTooltip;

#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemDraft {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub item: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub base: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rarity: Option<String>,
    pub copy: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub slot: Option<String>,
    pub affixes: Vec<ItemAffixEdit>,
    pub rolls: Vec<ItemRollEdit>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sockets: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub runes: Option<Vec<String>>,
}

#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemAffixEdit {
    pub kind: String,
    pub index: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub roll: Option<f64>,
}

#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemRollEdit {
    pub kind: String,
    pub index: u32,
    pub roll: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemPreview {
    pub name: String,
    pub base: String,
    pub rarity: String,
    pub text: String,
    pub tooltip: ItemTooltip,
    pub affixes: Vec<ItemAffixSlot>,
    pub rolls: Vec<ItemRoll>,
    pub sockets: u32,
    pub max_sockets: u32,
    pub runes: Vec<String>,
    pub rune_choices: Vec<ItemRuneChoice>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemAffixSlot {
    pub kind: String,
    pub index: u32,
    pub id: Option<String>,
    pub roll: Option<f64>,
    pub choices: Vec<ItemAffixChoice>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct RegexAffixes {
    pub similar: Vec<String>,
    pub mods: Vec<RegexModifier>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct RegexModifier {
    pub kind: String,
    pub group: Option<String>,
    pub level: u32,
    pub lines: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemAffixChoice {
    pub id: String,
    pub label: String,
    pub lines: Vec<String>,
    pub level: u32,
    pub has_range: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemRoll {
    pub kind: String,
    pub index: u32,
    pub line: String,
    pub roll: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemRuneChoice {
    pub name: String,
    pub category: String,
    pub lines: Vec<String>,
    pub level: u32,
    pub limit: Option<u32>,
}

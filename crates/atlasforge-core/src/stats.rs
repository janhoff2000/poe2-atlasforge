use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

/// A calculated build, as returned by the engine's `af_stats` (lua/api.lua).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct BuildStats {
    pub character: CharacterInfo,
    /// The stats PoB shows in its sidebar, in the same order and with the same rules.
    pub display: Vec<DisplayStat>,
    /// Every numeric top-level output value (`Life`, `TotalDPS`, `FireResist`, ...).
    pub output: BTreeMap<String, f64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CharacterInfo {
    pub level: Option<u32>,
    pub class_name: Option<String>,
    pub ascendancy: Option<String>,
    pub main_skill: Option<String>,
    /// Why PoB turned the main skill off ("Main Hand weapon is not usable with this skill").
    pub main_skill_disabled: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DisplayStat {
    pub details: Vec<crate::CalcDetail>,
    /// Stat name as PoB saves it in build files (`<PlayerStat stat="...">`).
    pub key: String,
    pub label: String,
    pub value: f64,
    /// PoB's printf-style format hint, e.g. `d`, `.1f`, `d%%`.
    pub fmt: Option<String>,
    /// Display scaling of the raw `value`: `percent` (×100) or `modifier` (×100 − 100).
    pub scale: Option<String>,
    /// Index of the sidebar group this stat belongs to (PoB separates groups with blank rows).
    pub group: u32,
    /// PoB's game colour for the label, e.g. `#E05030` for life. `None` means default text colour.
    pub color: Option<String>,
}

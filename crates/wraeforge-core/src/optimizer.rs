use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "snake_case")]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
pub enum SearchStrategy {
    Extend,
    Refine,
    Rebuild,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
pub struct Goal {
    pub stat: String,
    pub weight: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
pub struct PointBudget {
    pub passives: u32,
    pub per_weapon_set: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
pub struct SearchRequest {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub strategy: Option<SearchStrategy>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub locked_nodes: Option<Vec<u32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub locked_branches: Option<Vec<u32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub locked_supports: Option<Vec<u32>>,
    pub goals: Vec<Goal>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub weapon_set: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub other_group: Option<u32>,
    pub points: u32,
    pub supports: u32,
    pub replace_supports: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub include_lineage: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max_support_tier: Option<u32>,
    pub time_ms: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exhaustive: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub support_ids: Option<Vec<String>>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SearchResult {
    pub other_weapon_set: Option<u32>,
    pub active_weapon_set: u32,
    pub weapon_set: u32,
    pub point_limit: u32,
    pub search_id: u32,
    pub baseline: Vec<f64>,
    pub tested: u32,
    pub elapsed_ms: u32,
    pub exhaustive: bool,
    pub cancelled: bool,
    pub candidates: u32,
    pub plans: Vec<Plan>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Plan {
    pub refunded: Vec<PassivePick>,
    pub point_cost: u32,
    pub values: Vec<f64>,
    pub score: f64,
    pub nodes: Vec<PassivePick>,
    pub removed: Vec<EquippedSupport>,
    pub enabled: Vec<EquippedSupport>,
    pub gems: Vec<SupportPick>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct EquippedSupport {
    pub index: u32,
    pub name: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct PassivePick {
    pub weapon_set: u32,
    pub id: u32,
    pub name: String,
    pub stats: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SupportPick {
    pub id: String,
    pub name: String,
}

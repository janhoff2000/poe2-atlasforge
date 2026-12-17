use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::TooltipLine;

/// The passive tree as PoB's PassiveTreeView draws it (`af_tree` in lua/api.lua). It depends
/// only on the tree version, so apps can fetch it once per version. Positions and sizes are
/// tree units, y down; sizes are half extents, as PoB draws them.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TreeLayout {
    /// PoB's tree version key, e.g. `1_0`. The art files live in `src/TreeData/<version>/`.
    pub version: String,
    pub nodes: Vec<TreeNode>,
    /// PoB's textured link quads between nodes.
    pub connectors: Vec<TreeConnector>,
    /// Named regions of the sprite sheets.
    pub sprites: HashMap<String, Sprite>,
    /// Named whole-file images (the link textures), as file names.
    pub images: HashMap<String, String>,
    /// Each class's centre artwork and its ascendancies' artwork.
    pub classes: Vec<ClassArt>,
    /// The faint images in the middle of node groups.
    pub decorations: Vec<Decoration>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TreeNode {
    pub id: u32,
    pub x: f64,
    pub y: f64,
    /// PoB's node type: `Normal`, `Notable`, `Keystone`, `Socket`, `ClassStart`, `AscendClassStart`.
    pub kind: String,
    pub name: String,
    /// The node's stat lines, without PoB's colour codes.
    pub stats: Vec<String>,
    /// The ascendancy the node belongs to, e.g. `Knight`.
    pub ascendancy: Option<String>,
    /// How far from its centre PoB counts the mouse as over the node.
    pub radius: f64,
    /// Nodes that must all be allocated before this one shows on the tree.
    pub unlock: Vec<u32>,
    pub icon: Option<String>,
    pub icon_size: f64,
    pub frames: Option<NodeFrames>,
    pub frame_size: f64,
    /// Artwork PoB draws behind the node, bright once it is allocated.
    pub effect: Option<String>,
    pub effect_size: f64,
}

/// The frame sprite for each node state: not allocated, on the path being previewed, allocated.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NodeFrames {
    pub unalloc: String,
    pub path: String,
    pub alloc: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Sprite {
    /// The sheet's file name.
    pub file: String,
    /// The region in texture coordinates (0..1).
    pub u0: f64,
    pub v0: f64,
    pub u1: f64,
    pub v1: f64,
    /// The region's size in pixels.
    pub w: f64,
    pub h: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TreeConnector {
    pub a: u32,
    pub b: u32,
    pub ascendancy: Option<String>,
    /// Prefix of the texture's name in [`TreeLayout::images`]; append the line state.
    pub art: String,
    /// Texture coordinates of the quad's four corners (u, v pairs).
    pub uv: Vec<f64>,
    /// The quad's four corners (x, y pairs) for each line state.
    pub quads: HashMap<LineState, Vec<f64>>,
}

/// How PoB draws a link between two nodes, which picks its texture.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub enum LineState {
    Normal,
    Intermediate,
    Active,
}

/// An attribute node's choice, by the name PoB's hotkeys use.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub enum Attribute {
    Strength,
    Dexterity,
    Intelligence,
}

impl Attribute {
    pub fn name(self) -> &'static str {
        match self {
            Attribute::Strength => "Strength",
            Attribute::Dexterity => "Dexterity",
            Attribute::Intelligence => "Intelligence",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ClassArt {
    pub id: u32,
    pub name: String,
    pub start_node: Option<u32>,
    pub background: Option<ClassBackground>,
    pub ascendancies: Vec<AscendancyArt>,
}

/// The class portrait at the tree's centre, with the ring around it and the ring's highlight,
/// which PoB turns to face the class's start node.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ClassBackground {
    pub sprite: String,
    pub x: f64,
    pub y: f64,
    pub size: f64,
    pub ring_sprite: String,
    pub ring_size: f64,
    pub active_sprite: String,
    pub active_size: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AscendancyArt {
    pub id: String,
    pub sprite: String,
    pub x: f64,
    pub y: f64,
    pub size: f64,
    /// The ascendancy this one stands in for when chosen (PoB hides it otherwise).
    pub replace: Option<String>,
    /// The ascendancy that, when chosen, takes this one's place.
    pub replace_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Decoration {
    pub x: f64,
    pub y: f64,
    pub sprite: String,
    pub size: f64,
    pub unlock: Vec<u32>,
}

/// The nodes the current build has allocated (`af_allocation` in lua/api.lua).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TreeAllocation {
    /// Tree version the build uses; matches [`TreeLayout::version`].
    pub version: String,
    /// The build's class, as [`ClassArt::id`] names it.
    pub class_id: u32,
    /// The build's ascendancy, as [`TreeNode::ascendancy`] names it.
    pub ascendancy: Option<String>,
    pub nodes: Vec<AllocatedNode>,
    /// PoB's points counter; `None` before PoB has worked it out.
    pub points: Option<PassivePoints>,
    /// Whether [`crate::Engine::undo_tree`] has a change to undo.
    pub can_undo: bool,
    /// Whether [`crate::Engine::redo_tree`] has an undone change to redo.
    pub can_redo: bool,
}

/// The points counter in PoB's top bar and its tooltip (`passivePoints` in lua/api.lua).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct PassivePoints {
    pub manual_budget: Option<crate::PointBudget>,
    pub level_points: u32,
    pub quest_points: u32,
    pub imported_quest_minimum: Option<u32>,
    pub suggested_campaign: Option<String>,
    pub automatic_level: bool,
    pub passive_ceiling: u32,
    pub level_limit: u32,
    pub available: u32,
    pub set_available: u32,
    pub joint_available: u32,
    pub set_limit: u32,
    pub active_weapon_set: u32,
    pub passives: PointCount,
    /// PoE2's weapon-set passive points, one count per weapon set.
    pub weapon_sets: Vec<PointCount>,
    pub ascendancy: PointCount,
    /// The level the allocated points need, as PoB estimates it.
    pub required_level: Option<u32>,
    /// Where in the campaign that level is: "Act 3", "Endgame".
    pub progress: Option<String>,
    /// Passive points from items and the like, on top of levels and quests.
    pub extra_points: i32,
    /// PoB's build warnings, such as "You have too many passive points allocated".
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct PointCount {
    pub used: i32,
    pub max: i32,
    /// PoB's colour for a weapon set ("#RRGGBB").
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct AllocatedNode {
    pub id: u32,
    /// PoE2 weapon-set passive points: 0 for the shared tree, 1 or 2 for one weapon set only.
    pub weapon_set: u8,
    /// For a node allocated with a choice (an attribute, a notable's variant): what was chosen, in
    /// place of the layout's name, stats and icon.
    pub chosen: Option<ChosenNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ChosenNode {
    pub name: String,
    pub stats: Vec<String>,
    pub icon: Option<String>,
}

/// One option a node asks for before it is allocated (`af_node_choices` in lua/api.lua).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NodeChoice {
    /// What to pass to [`crate::Engine::toggle_node`] to pick this option.
    pub index: u32,
    pub name: String,
    pub stats: Vec<String>,
    /// PoB's colour for an attribute ("#RRGGBB"); none for variants.
    pub color: Option<String>,
    /// The option an allocated node has now.
    pub selected: bool,
}

/// What clicking a node did (`af_toggle_node` in lua/api.lua).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NodeToggle {
    /// The tree changed and the build was recalculated.
    pub changed: bool,
    /// The options to pick from when the node needs a choice first; nothing changed then.
    pub choices: Vec<NodeChoice>,
    /// Why nothing changed, when PoB refuses the click.
    pub message: Option<String>,
}

/// What hovering a node shows in PoB (`af_node_preview` in lua/api.lua).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NodePreview {
    /// `add` for a node not allocated, `remove` for an allocated one, `granted` when an item grants it.
    pub action: String,
    /// Passive points needed to reach the node; 0 when it is allocated.
    pub points: u32,
    /// The nodes PoB highlights while the node is hovered.
    pub highlight: Vec<u32>,
    pub tooltip: NodeTooltip,
}

/// PoB's tooltip for a node, line by line as PassiveTreeView writes it, without PoB's tips on
/// its own keys and clicks.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NodeTooltip {
    /// Which header artwork PoB draws behind the title: `PASSIVE`, `NOTABLE`, `KEYSTONE`,
    /// `JEWEL`, `ASCENDANCY`, those with an `ORACLE_` prefix, or `UNKNOWN`.
    pub header: String,
    /// The line PoB draws on the header: the node's name.
    pub title: TooltipLine,
    pub lines: Vec<TooltipLine>,
    /// The tooltips of the skills the node grants, which PoB draws beside it; empty for most nodes.
    pub skills: Vec<TooltipLine>,
}

/// One display stat's change, formatted by PoB.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct StatChange {
    pub label: String,
    pub color: Option<String>,
    /// The change in the stat's own unit, e.g. `+15` or `-1,204.5`.
    pub change: String,
    /// The relative change, e.g. `+4.9%`, for stats PoB compares that way.
    pub percent: Option<String>,
    /// The change per passive point, for path changes.
    pub per_point: Option<String>,
    /// Whether the change makes the build better (higher, or lower for stats where lower is better).
    pub better: bool,
    /// The stat is the minion's rather than the player's.
    pub minion: bool,
}

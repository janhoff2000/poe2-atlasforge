//! The Items tab: the slots of the active item set, the build's items, and PoB's item tooltips.

use serde::{Deserialize, Serialize};

use crate::{ColorRun, StatChange, TooltipLine};

/// The active item set as PoB's Items tab shows it (`af_items` in lua/api.lua).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Items {
    pub item_set: u32,
    pub item_sets: Vec<ItemSet>,
    /// The weapon set in use, from 1.
    pub weapon_set: u32,
    /// How many weapon sets the build has: 2, or 3 with "Gain an additional Weapon Set".
    pub weapon_sets: u32,
    /// The slots PoB lists, in its order. Weapon slots are the active weapon set's.
    pub slots: Vec<ItemSlot>,
    /// Every item in the build, in PoB's list order.
    pub items: Vec<ItemEntry>,
    /// Whether [`ItemEdit::Undo`] has a change to undo.
    pub can_undo: bool,
    /// Whether [`ItemEdit::Redo`] has an undone change to redo.
    pub can_redo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemSet {
    pub id: u32,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemSlot {
    /// PoB's slot name, which [`ItemEdit`] takes: "Weapon 1 Swap", "Ring 2", "Jewel 26725".
    pub name: String,
    /// What PoB calls it on screen: "Weapon 1", "Socket #2", "Jewel #1".
    pub label: String,
    /// The slot without its weapon set: "Weapon 1" for "Weapon 1 Swap".
    pub place: String,
    pub blocked_by: Option<ItemSummary>,
    /// The passive node of a jewel socket on the tree.
    pub node: Option<u32>,
    /// The slot of the item a jewel socket is on.
    pub parent: Option<String>,
    pub item: Option<ItemSummary>,
    pub runes: Vec<String>,
    pub equipped_runes: Vec<crate::ItemRuneChoice>,
    /// Whether the flask or charm in it is switched on; `None` for slots without that switch.
    pub active: Option<bool>,
    /// The ids of the build's items that can go in this slot, as its dropdown in PoB lists them.
    pub choices: Vec<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemSummary {
    pub id: u32,
    /// "Rage Skin, Vaal Cuirass", as PoB names items in its lists.
    pub name: String,
    /// A rare's or unique's own name.
    pub title: Option<String>,
    /// The base type without PoB's variant note: "Vaal Cuirass".
    pub base: Option<String>,
    /// PoB's rarity: NORMAL, MAGIC, RARE, UNIQUE or RELIC.
    pub rarity: String,
    /// The rarity's colour in PoB, `#rrggbb`.
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemEntry {
    pub owners: Vec<String>,
    pub runes: Vec<String>,
    pub item: ItemSummary,
    /// The slot of the active item set it is in.
    pub slot: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DropComparison {
    pub tooltip: ItemTooltip,
    pub options: Vec<DropOption>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct DropOption {
    pub slot: String,
    pub verdict: String,
    pub warnings: Vec<String>,
    pub highlights: Vec<StatChange>,
    pub changes: Vec<StatChange>,
    pub usable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemAdvice {
    pub character_level: u32,
    pub preview_base: Option<String>,
    pub preview_weapon: Option<String>,
    pub skill: Option<String>,
    pub damage_stat: String,
    pub baseline: Vec<ItemMetric>,
    pub gains: Vec<ItemStatGain>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemMetric {
    pub stat: String,
    pub value: f64,
    pub missing: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemStatGain {
    pub priority: Option<String>,
    pub tier_level: u32,
    pub changes: Vec<ItemMetric>,
    pub modifier: String,
    pub kind: String,
    pub gain: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct CatalogItem {
    pub item: ItemSummary,
    pub raw: String,
    pub category: String,
    pub league: Option<String>,
    pub obtainable: bool,
    pub meets_level: bool,
    pub meets_attributes: bool,
}

/// An item to show PoB's tooltip for. With `slot`, as hovering it in that slot's dropdown: the
/// stat changes are for that slot only (PoB's "Show tooltips only for affected slots").
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemRef {
    pub id: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slot: Option<String>,
}

/// PoB's item tooltip, line by line as ItemsTab:AddItemTooltip writes it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemTooltip {
    /// Picks PoB's header art: NORMAL, MAGIC, RARE, UNIQUE, RELIC.
    pub rarity: String,
    /// The rarity's colour in PoB, `#rrggbb`, which PoB draws the border in.
    pub color: Option<String>,
    /// Runic items get PoB's runic header art.
    pub runic: bool,
    pub lines: Vec<TooltipLine>,
    /// What equipping, removing or switching on the item would change, one entry per slot PoB
    /// compares.
    pub comparisons: Vec<ItemComparison>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemComparison {
    /// PoB's heading, such as "Equipping this item in Gloves will give you:" and "(replacing ...)",
    /// one entry per line.
    pub heading: Vec<Vec<ColorRun>>,
    pub changes: Vec<StatChange>,
}

/// A change on the Items tab, as PoB's controls make it.
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields, tag = "kind", rename_all = "snake_case")]
pub enum ItemEdit {
    Craft { draft: crate::ItemDraft },
    ImportItem { slot: String, name: String, rare: bool },
    /// Puts an item in a slot, or empties it with `item` `None`.
    Equip {
        slot: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        item: Option<u32>,
    },
    /// Switches the flask or charm in a slot on or off.
    Active { slot: String, active: bool },
    /// The weapon set in use, from 1.
    WeaponSet { set: u32 },
    ItemSet { id: u32 },
    CreateItemSet { title: String },
    CopyItemSet { id: u32, title: String },
    RenameItemSet { id: u32, title: String },
    DeleteItemSet { id: u32 },
    /// Adds an item copied in the game (Ctrl+C over it) and equips it where a slot for it is empty.
    Paste { text: String },
    /// Removes an item from the build.
    Delete { item: u32 },
    Duplicate { item: u32 },
    QuickEquip { item: u32, second: bool },
    SortItems,
    DeleteUnused,
    Undo,
    Redo,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ItemEditResult {
    pub changed: bool,
    /// Why PoB refused, such as an item that can't go in the slot.
    pub message: Option<String>,
    /// The item [`ItemEdit::Paste`] added.
    pub item: Option<u32>,
}

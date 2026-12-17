//! The Skills tab: socket groups, their gems, and the main skill the stats are for.
//!
//! Positions (`group`, `gem`, `main_group`, `main_skill`) count from 0 in list order.

use serde::{Deserialize, Serialize};

/// Every socket group of the active skill set (`af_skills` in lua/api.lua).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Skills {
    pub recommended_support_tier: u32,
    pub support_tier_area_levels: Vec<u32>,
    pub groups: Vec<SocketGroup>,
    pub weapon_icons: std::collections::BTreeMap<String, String>,
    pub spirit: Spirit,
    /// The group the stats are calculated for; `None` when the build has no groups.
    pub main_group: Option<u32>,
    /// Whether [`SkillEdit::Undo`] has a change to undo.
    pub can_undo: bool,
    /// Whether [`SkillEdit::Redo`] has an undone change to redo.
    pub can_redo: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Spirit {
    pub total: f64,
    pub reserved: f64,
    pub remaining: f64,
}

/// A skill gem with its supports, or a skill granted by an item or the weapon.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SocketGroup {
    /// The label the user gave it; empty when none.
    pub label: String,
    /// What PoB shows in its list: the label, or else the active skills' names.
    pub display_label: String,
    pub enabled: bool,
    /// Counted in PoB's Full DPS.
    pub full_dps: bool,
    /// What grants a group the user didn't make; `None` for the user's own.
    pub granted_by: Option<GrantedBy>,
    /// The item slot that grants it, such as "Weapon 1".
    pub slot: Option<String>,
    /// Groups made by items or PoB itself can't be deleted.
    pub deletable: bool,
    /// False for skills PoB applies no support gems to, such as curses an item casts on hit.
    pub takes_supports: bool,
    /// Which of [`SocketGroup::skills`] the stats use when this is the main group.
    pub main_skill: u32,
    /// The weapon sets the build has (two, or three with an extra set), and whether the group is
    /// used in each.
    pub weapon_sets: Vec<WeaponSet>,
    /// Why the weapon sets can't be changed: skills from weapons and Spirit reservations.
    pub weapon_sets_fixed: Option<String>,
    /// The active skills the group grants, which may come from supports as well as skill gems.
    pub skills: Vec<GroupSkill>,
    pub gems: Vec<Gem>,
}

/// A gem in a socket group.
/// Where a granted skill comes from, as PoB's socket group tooltip names its source.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, tag = "kind", rename_all = "snake_case")]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub enum GrantedBy {
    /// An equipped item: one that grants the skill, or the weapon whose default attack it is.
    Item {
        name: String,
        /// The item's rarity colour ("#RRGGBB").
        color: Option<String>,
    },
    /// An allocated passive or ascendancy node, as [`crate::TreeNode::id`] names it.
    Passive { id: u32, name: String },
    /// PoB's Thorns group, which it adds while the build deals thorns damage.
    Thorns,
    /// A default attack with nothing equipped in its slot.
    Unarmed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Gem {
    pub name: String,
    /// PoB's gem id; `None` for skills granted by items.
    pub gem_id: Option<String>,
    /// Whether PoB has gem data for it, which its tooltip needs. Some skills granted by items have none,
    /// and PoB shows them without a tooltip.
    pub has_tooltip: bool,
    pub tier: Option<u32>,
    pub level: u32,
    /// The highest level the gem reaches without corruption.
    pub max_level: Option<u32>,
    pub quality: u32,
    pub enabled: bool,
    pub support: bool,
    /// The gem's attribute colour, as PoB draws it ("#RRGGBB").
    pub color: Option<String>,
    /// The game's own id for the gem item ("Metadata/Items/Gems/..."), as PoB's gem data has it.
    pub game_id: Option<String>,
    /// A meta gem (Cast on Critical, ...): other skill gems go into its group as the skills it
    /// triggers.
    pub meta: bool,
    /// The skill's square icon in PoB's art: "<atlas file>/<layer>" in `Data/Skills`, layers
    /// counted from 1. `None` for skills without art, which is most supports.
    pub icon: Option<String>,
    /// Why PoB can't use the gem.
    pub error: Option<String>,
    /// The character level the gem's level needs.
    pub required_level: Option<u32>,
    /// The skill an item grants: it can't be changed or removed.
    pub fixed: bool,
    /// PoB's Count: the skill's DPS is multiplied by it, for totems, minions, traps, mines and
    /// projectiles that hit more than once.
    pub count: u32,
    /// The gem grants a skill, so PoB offers [`Gem::count`].
    pub has_count: bool,
    pub corruption: Corruption,
    /// PoB offers [`Gem::corruption`]: gems that grant a skill, except skills from items.
    pub corruptible: bool,
}

/// A gem PoB's gem picker offers.
/// A gem's corruption, as PoB's Corrupt field offers it.
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields, rename_all = "snake_case")]
pub enum Corruption {
    NotCorrupted,
    PlusOneLevel,
    Corrupted,
    MinusOneLevel,
}

/// One of a group's active skills, with the choices PoB's sidebar offers for it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct GroupSkill {
    /// As PoB names it in the main skill list.
    pub name: String,
    /// Which of [`SocketGroup::gems`] grants it; `None` for skills that come from elsewhere.
    pub gem: Option<u32>,
    /// The skill's stat sets, the parts the game shows apart when you hold Alt ("Buff",
    /// "Explosion"); the stats are for [`GroupSkill::stat_set`].
    pub stat_sets: Vec<String>,
    pub stat_set: u32,
    /// PoB's skill parts, for the few skills that have them; the stats are for [`GroupSkill::part`].
    pub parts: Vec<String>,
    pub part: u32,
    /// Why PoB's calculation turned the skill off ("This skill requires a Shield").
    pub disabled: Option<String>,
}

/// One of PoB's Set checkboxes on a socket group.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct WeaponSet {
    /// The group is used while this weapon set is out.
    pub enabled: bool,
    /// The group's skill can be used with the weapons in this set.
    pub usable: bool,
    pub disabled_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct GemInfo {
    pub id: String,
    pub name: String,
    pub support: bool,
    /// Lineage supports, which PoB lists apart.
    pub lineage: bool,
    /// Gems from earlier versions of the game, hidden unless [`GemOptions::show_legacy`].
    pub legacy: bool,
    pub color: Option<String>,
    /// As [`Gem::game_id`].
    pub game_id: Option<String>,
    /// As [`Gem::icon`].
    pub icon: Option<String>,
    pub max_level: u32,
    /// The character level needed at the minimum cutting tier (level one for supports).
    pub required_level: u32,
    /// The first tag shown by the game, such as Attack or Spell.
    pub gem_type: Option<String>,
    /// The gem's remaining tags as the game lists them ("AoE, Melee, Slam").
    pub tags: String,
    /// The gem's cutting tier, when PoB provides a positive tier.
    pub tier: Option<u32>,
    /// The game's weapon requirement labels.
    pub weapons: Vec<String>,
    pub persistent: bool,
    /// A positive base Spirit reservation on a granted skill at any level.
    pub reserves_spirit: bool,
}

/// PoB's Gem Options: how the gem pickers list gems and what a newly added gem starts with. Saved
/// with the build.
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct GemOptions {
    /// List the gems that raise [`GemOptions::sort_field`] the most first.
    pub sort_by_dps: bool,
    /// The output stat the gems are sorted by: `FullDPS`, `CombinedDPS`, `TotalDPS`,
    /// `AverageDamage`, `TotalDot`, `BleedDPS`, `IgniteDPS`, `TotalPoisonDPS` or `TotalEHP`.
    pub sort_field: String,
    pub default_level: DefaultGemLevel,
    /// 0 to 23.
    pub default_quality: u32,
    pub show_supports: SupportFilter,
    pub show_legacy: bool,
}

/// The level a newly added gem starts at.
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields, rename_all = "snake_case")]
pub enum DefaultGemLevel {
    /// The highest level without corruption.
    NormalMaximum,
    /// The highest level, corrupted for +1 where the gem allows it.
    CorruptedMaximum,
    /// The highest level the character meets the requirement for; gems needing a higher level
    /// aren't offered.
    CharacterLevel,
}

/// Which supports the gem picker offers.
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields, rename_all = "snake_case")]
pub enum SupportFilter {
    All,
    Lineage,
    /// Every support except lineage ones.
    Normal,
}

/// A gem to show PoB's tooltip for: one in a socket group (positions from 0), or any gem by id as
/// the gem picker would add it.
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields, untagged)]
pub enum GemRef {
    InGroup {
        group: u32,
        gem: u32,
    },
    /// With `group`, the tooltip also says what adding the gem to that group would change.
    ById {
        id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        group: Option<u32>,
    },
    InNewGroup {
        new_group: String,
    },
}

/// PoB's gem tooltip, line by line as GemTooltip writes it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct GemTooltip {
    /// The skill's square icon, as [`Gem::icon`].
    pub icon: Option<String>,
    pub background: Option<GemBackground>,
    /// Lineage gems get PoB's unique header.
    pub lineage: bool,
    pub lines: Vec<TooltipLine>,
    /// "Selecting this gem will give you:", for a [`GemRef::ById`] with a group.
    pub changes: Option<Vec<crate::StatChange>>,
}

/// The skill's art behind the tooltip: a layer of one of PoB's background atlases, of which the
/// art fills the top-left `width` by `height`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct GemBackground {
    pub art: String,
    pub width: u32,
    pub height: u32,
    pub atlas_width: u32,
    pub atlas_height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields, tag = "kind", rename_all = "snake_case")]
pub enum TooltipLine {
    Text {
        /// PoB's font size in pixels.
        size: f64,
        /// PoB's font: "FONTIN SC", "FONTIN ITALIC", "FONTIN" or "VAR".
        font: String,
        center: bool,
        /// Drawn on PoB's striped background, as every other stat line is.
        striped: bool,
        /// PoB indents the line, which it does for the gem's header details.
        indented: bool,
        runs: Vec<ColorRun>,
    },
    /// A line with no text, which PoB writes for space.
    Blank {
        size: f64,
    },
    Separator {
        size: f64,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct ColorRun {
    pub text: String,
    /// `#rrggbb`.
    pub color: String,
}

/// How each gem would change the sort stat if it were added to a group.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct GemRanking {
    /// As [`GemOptions::sort_field`].
    pub field: String,
    /// The stat as it is now.
    pub base: f64,
    pub gems: Vec<RankedGem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct RankedGem {
    pub id: String,
    /// A support that can support one of the group's skills. PoB lists these first.
    pub can_support: bool,
    /// The stat with this gem added; `None` where PoB doesn't calculate it, because the gem
    /// wouldn't change it.
    pub value: Option<f64>,
}

/// A change on the Skills tab, as PoB's controls make it.
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields, tag = "kind", rename_all = "snake_case")]
pub enum SkillEdit {
    /// PoB's "New" button: an empty, enabled group at the end.
    NewGroup,
    NewGroupWithGem {
        gem_id: String,
    },
    DeleteGroup {
        group: u32,
    },
    /// Makes a group the one the stats are for, and optionally picks which of its skills.
    SetMain {
        group: u32,
        #[serde(skip_serializing_if = "Option::is_none")]
        skill: Option<u32>,
    },
    /// Which of a skill's [`GroupSkill::stat_sets`] the stats are for.
    StatSet { group: u32, skill: u32, index: u32 },
    /// Which of a skill's [`GroupSkill::parts`] the stats are for.
    Part { group: u32, skill: u32, index: u32 },
    /// Use the group in one of the build's [`SocketGroup::weapon_sets`], or stop using it there.
    WeaponSet { group: u32, set: u32, enabled: bool },
    Group {
        group: u32,
        #[serde(skip_serializing_if = "Option::is_none")]
        enabled: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none")]
        full_dps: Option<bool>,
        #[serde(skip_serializing_if = "Option::is_none")]
        label: Option<String>,
    },
    /// Adds a gem at PoB's default level and quality.
    AddGem {
        group: u32,
        gem_id: String,
    },
    Gem {
        group: u32,
        gem: u32,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        level: Option<u32>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        quality: Option<u32>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        enabled: Option<bool>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        count: Option<u32>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        corruption: Option<Corruption>,
    },
    RemoveGem {
        group: u32,
        gem: u32,
    },
    Undo,
    Redo,
}

/// What a [`SkillEdit`] did.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SkillEditResult {
    pub changed: bool,
    /// Why PoB refused, such as deleting a group an item grants.
    pub message: Option<String>,
}

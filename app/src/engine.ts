// Typed wrappers around the Rust commands in src-tauri/src/main.rs.
// Field names mirror crates/atlasforge-core/src/stats.rs.
import { invoke } from "@tauri-apps/api/core";

export interface CharacterInfo {
  level: number | null;
  class_name: string | null;
  ascendancy: string | null;
  main_skill: string | null;
  /** Why PoB turned the main skill off ("Main Hand weapon is not usable with this skill"). */
  main_skill_disabled: string | null;
}

export interface DisplayStat {
  key: string;
  label: string;
  value: number;
  fmt: string | null;
  /** How PoB scales the raw value for display: percent (×100) or modifier (×100 − 100). */
  scale: "percent" | "modifier" | null;
  /** Index of the sidebar group (PoB separates groups with blank rows). */
  group: number;
  /** PoB's game colour for the label (#RRGGBB), e.g. life red. */
  color: string | null;
}

export interface BuildStats {
  character: CharacterInfo;
  display: DisplayStat[];
  output: Record<string, number>;
}

/**
 * The passive tree as PoB's PassiveTreeView draws it (crates/atlasforge-core/src/tree.rs).
 * Positions and sizes are tree units, y down; sizes are half extents.
 */
export interface TreeLayout {
  /** PoB's tree version key, e.g. "1_0"; also the folder of the art files. */
  version: string;
  nodes: TreeNode[];
  connectors: TreeConnector[];
  sprites: Record<string, Sprite>;
  /** Named whole-file images (the link textures), as file names. */
  images: Record<string, string>;
  classes: ClassArt[];
  decorations: Decoration[];
}

export interface TreeNode {
  id: number;
  x: number;
  y: number;
  kind: "Normal" | "Notable" | "Keystone" | "Socket" | "ClassStart" | "AscendClassStart";
  name: string;
  stats: string[];
  reminder: string[];
  flavour: string | null;
  /** PoB's tooltip header kind: PASSIVE, NOTABLE, KEYSTONE, JEWEL, ASCENDANCY, ORACLE_..., or UNKNOWN. */
  header: string;
  ascendancy: string | null;
  /** How far from its centre PoB counts the mouse as over the node. */
  radius: number;
  /** Nodes that must all be allocated before this one shows. */
  unlock: number[];
  icon: string | null;
  icon_size: number;
  frames: { unalloc: string; path: string; alloc: string } | null;
  frame_size: number;
  effect: string | null;
  effect_size: number;
}

/** A region of a sprite sheet, in texture coordinates, and its size in pixels. */
export interface Sprite {
  file: string;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  w: number;
  h: number;
}

export type LineState = "Normal" | "Intermediate" | "Active";

/** PoB's textured quad for the link between two nodes; the texture is `images[art + state]`. */
export interface TreeConnector {
  a: number;
  b: number;
  ascendancy: string | null;
  art: string;
  uv: number[];
  quads: Partial<Record<LineState, number[]>>;
}

export interface ClassArt {
  id: number;
  name: string;
  start_node: number | null;
  background: {
    sprite: string;
    x: number;
    y: number;
    size: number;
    ring_sprite: string;
    ring_size: number;
    active_sprite: string;
    active_size: number;
  } | null;
  ascendancies: {
    id: string;
    sprite: string;
    x: number;
    y: number;
    size: number;
    replace: string | null;
    replace_by: string | null;
  }[];
}

export interface Decoration {
  x: number;
  y: number;
  sprite: string;
  size: number;
  unlock: number[];
}

export interface TreeAllocation {
  version: string;
  class_id: number;
  ascendancy: string | null;
  nodes: AllocatedNode[];
  /** PoB's points counter; null before PoB has worked it out. */
  points: PassivePoints | null;
  /** Whether editTree("undo") has a change to undo. */
  can_undo: boolean;
  /** Whether editTree("redo") has an undone change to redo. */
  can_redo: boolean;
}

/** The points counter in PoB's top bar and its tooltip. */
export interface PassivePoints {
  passives: PointCount;
  /** PoE2's weapon-set passive points, one count per weapon set. */
  weapon_sets: PointCount[];
  ascendancy: PointCount;
  /** The level the allocated points need, as PoB estimates it. */
  required_level: number | null;
  /** Where in the campaign that level is: "Act 3", "Endgame". */
  progress: string | null;
  /** Passive points from items and the like, on top of levels and quests. */
  extra_points: number;
  /** PoB's build warnings, such as "You have too many passive points allocated". */
  warnings: string[];
}

export interface PointCount {
  used: number;
  max: number;
  /** PoB's colour for a weapon set ("#RRGGBB"). */
  color: string | null;
}

export interface AllocatedNode {
  id: number;
  /** 0 for the shared tree, 1 or 2 for PoE2's weapon-set passive points. */
  weapon_set: number;
  /** For a node allocated with a choice (an attribute, a notable's variant): what was chosen. */
  name: string | null;
  stats: string[];
  icon: string | null;
}

export interface CalcResult {
  stats: BuildStats;
  allocation: TreeAllocation;
  elapsed_ms: number;
}

export const treeLayout = () => invoke<TreeLayout>("tree_layout");

/** One display stat's change, formatted by PoB (crates/atlasforge-core/src/tree.rs). */
export interface StatChange {
  label: string;
  /** e.g. "+15" or "-1,204.5". */
  change: string;
  /** e.g. "+4.9%", for stats PoB compares relatively. */
  percent: string | null;
  per_point: string | null;
  better: boolean;
  minion: boolean;
}

/** What hovering a node previews, as PoB's tooltip shows it. */
export interface NodePreview {
  /** "add" for a node not allocated, "remove" for an allocated one, "granted" when an item grants it. */
  action: "add" | "remove" | "granted";
  /** Passive points to reach the node; 0 when allocated. */
  points: number;
  reachable_without_path: boolean;
  /** Nodes that come with this one: its path, or the nodes depending on an allocated node. */
  path_length: number;
  /** The nodes PoB highlights while the node is hovered. */
  highlight: number[];
  node_changes: StatChange[];
  path_changes: StatChange[];
}

export const nodePreview = (id: number) => invoke<NodePreview>("node_preview", { id });

/** One option a node asks for before it is allocated: an attribute, or a notable's variant. */
export interface NodeChoice {
  index: number;
  name: string;
  stats: string[];
  /** PoB's colour for an attribute ("#RRGGBB"); null for variants. */
  color: string | null;
  /** The option an allocated node has now. */
  selected: boolean;
}

/** What clicking a node did: the recalculated build, or the choices it asks for, or why PoB refused. */
export interface NodeClick {
  result: CalcResult | null;
  choices: NodeChoice[];
  message: string | null;
}

export type AttributeName = "Strength" | "Dexterity" | "Intelligence";

/** Clicks a passive node as in PoB: removes it if allocated, else allocates it with its path. */
export const toggleNode = (id: number, pick?: { choice?: number; attribute?: AttributeName }) =>
  invoke<NodeClick>("toggle_node", { id, choice: pick?.choice ?? null, attribute: pick?.attribute ?? null });

export type TreeEdit = "reset" | "undo" | "redo";

/**
 * PoB's "Reset Tree" (which can be undone), Ctrl+Z and Ctrl+Y on the tree. Null when there was
 * nothing to do.
 */
export const editTree = (action: TreeEdit) => invoke<CalcResult | null>("edit_tree", { action });

export const nodeChoices = (id: number) => invoke<NodeChoice[]>("node_choices", { id });

/**
 * The nodes PoB's tree search highlights: every word (or "quoted phrase") must appear in a node's
 * name, stats, modifiers, type or ascendancy.
 */
export const searchNodes = (query: string) => invoke<number[]>("search_nodes", { query });

/** A build file in Path of Building's build folder (crates/atlasforge-core/src/saved_builds.rs). */
export interface SavedBuild {
  name: string;
  /** Subfolder with "/" separators, "" for the top level. */
  folder: string;
  path: string;
  level: number | null;
  class_name: string | null;
  ascendancy: string | null;
  /** Seconds since the Unix epoch. */
  modified: number | null;
}

export interface SavedBuilds {
  /** null when Path of Building (PoE2) has never saved a build on this computer. */
  dir: string | null;
  builds: SavedBuild[];
}

export const newBuild = () => invoke<CalcResult>("new_build");

export const savedBuilds = () => invoke<SavedBuilds>("saved_builds");

export const openSavedBuild = (path: string) => invoke<CalcResult>("open_saved_build", { path });

export const loadBuild = (code: string) => invoke<CalcResult>("load_build", { code });

/** Formats a sidebar stat the way PoB does: scaling, then its printf-style hint ("d", ".1f", "+d%%"...). */
export function formatStat({ value: raw, fmt, scale }: DisplayStat): string {
  const value = scale === "percent" ? raw * 100 : scale === "modifier" ? raw * 100 - 100 : raw;
  const spec = fmt ?? "d";
  const decimals = Number(/\.(\d)f/.exec(spec)?.[1] ?? 0);
  const text = value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const sign = spec.startsWith("+") && value >= 0 ? "+" : "";
  const suffix = spec.includes("%%") ? "%" : "";
  return sign + text + suffix;
}

/** The Skills tab: every socket group of the active skill set. Positions count from 0. */
export interface Skills {
  groups: SocketGroup[];
  /** The group the stats are calculated for; null when the build has no groups. */
  main_group: number | null;
  can_undo: boolean;
  can_redo: boolean;
}

/** A skill gem with its supports, or a skill granted by an item or the weapon. */
/** One of a group's active skills, with the choices PoB's sidebar offers for it. */
export interface GroupSkill {
  name: string;
  /** Which of the group's gems grants it; null for skills that come from elsewhere. */
  gem: number | null;
  /** The parts the game shows apart when you hold Alt ("Buff", "Explosion"); the stats are for `stat_set`. */
  stat_sets: string[];
  stat_set: number;
  /** PoB's skill parts, for the few skills that have them; the stats are for `part`. */
  parts: string[];
  part: number;
  /** Why PoB's calculation turned the skill off ("This skill requires a Shield"). */
  disabled: string | null;
}

/** One of PoB's Set checkboxes on a socket group. */
export interface WeaponSet {
  /** The group is used while this weapon set is out. */
  enabled: boolean;
  /** The group's skill can be used with the weapons in this set. */
  usable: boolean;
}

export interface SocketGroup {
  /** The label the user gave it; empty when none. */
  label: string;
  /** What PoB shows in its list: the label, or else the active skills' names. */
  display_label: string;
  enabled: boolean;
  /** Counted in PoB's Full DPS. */
  full_dps: boolean;
  /** Where a group the user didn't make comes from ("Default Attack", an item). */
  source: string | null;
  /** The item slot that grants it, such as "Weapon 1". */
  slot: string | null;
  deletable: boolean;
  /** Which of `skills` the stats use when this is the main group. */
  main_skill: number;
  /** The weapon sets the build has (two, or three with an extra set), and whether the group is used in each. */
  weapon_sets: WeaponSet[];
  /** Why the weapon sets can't be changed: skills from weapons and Spirit reservations. */
  weapon_sets_fixed: string | null;
  /** The active skills the group grants, which may come from supports as well as skill gems. */
  skills: GroupSkill[];
  gems: Gem[];
}

export interface Gem {
  name: string;
  gem_id: string | null;
  level: number;
  /** The highest level the gem reaches without corruption. */
  max_level: number | null;
  quality: number;
  enabled: boolean;
  support: boolean;
  /** The gem's attribute colour ("#RRGGBB"). */
  color: string | null;
  /** The game's own id for the gem item ("Metadata/Items/Gems/..."). */
  game_id: string | null;
  /** A meta gem (Cast on Critical, ...): other skill gems go into its group as the skills it triggers. */
  meta: boolean;
  /** The skill's square icon in PoB's art, for `gemIconUrl`; null for most supports. */
  icon: string | null;
  /** Why PoB can't use the gem. */
  error: string | null;
  required_level: number | null;
  /** A skill an item grants: it can't be changed or removed. */
  fixed: boolean;
  /** PoB's Count: the skill's DPS is multiplied by it, for totems, minions, traps, mines and projectiles that hit more than once. */
  count: number;
  /** The gem grants a skill, so PoB offers `count`. */
  has_count: boolean;
  corruption: Corruption;
  /** PoB offers `corruption`: gems that grant a skill, except skills from items. */
  corruptible: boolean;
}

/** A gem's corruption, as PoB's Corrupt field offers it. */
export type Corruption = "not_corrupted" | "plus_one_level" | "corrupted" | "minus_one_level";

/** A gem PoB's gem picker offers. */
export interface GemInfo {
  id: string;
  name: string;
  support: boolean;
  lineage: boolean;
  /** From earlier versions of the game, hidden unless `GemOptions.show_legacy`. */
  legacy: boolean;
  color: string | null;
  /** As `Gem.game_id`. */
  game_id: string | null;
  /** As `Gem.icon`. */
  icon: string | null;
  max_level: number;
  required_level: number;
  /** The gem's tags as the game lists them ("AoE, Melee, Slam"). */
  tags: string;
}

/** A change on the Skills tab, as PoB's controls make it. Positions count from 0. */
export type SkillEdit =
  | { kind: "new_group" }
  | { kind: "delete_group"; group: number }
  | { kind: "set_main"; group: number; skill?: number }
  | { kind: "stat_set"; group: number; skill: number; index: number }
  | { kind: "part"; group: number; skill: number; index: number }
  | { kind: "weapon_set"; group: number; set: number; enabled: boolean }
  | { kind: "group"; group: number; enabled?: boolean; full_dps?: boolean; label?: string }
  | { kind: "add_gem"; group: number; gem_id: string }
  | {
      kind: "gem";
      group: number;
      gem: number;
      level?: number;
      quality?: number;
      enabled?: boolean;
      count?: number;
      corruption?: Corruption;
    }
  | { kind: "remove_gem"; group: number; gem: number }
  | { kind: "undo" }
  | { kind: "redo" };

export interface SkillsChange {
  /** The recalculated build; null when nothing changed. */
  result: CalcResult | null;
  skills: Skills;
  /** Why PoB refused, such as deleting a group an item grants. */
  message: string | null;
}

export const skills = () => invoke<Skills>("skills");

/** Where the app serves a skill's icon from PoB's art. */
export const gemIconUrl = (icon: string) => `http://pob.localhost/gem-icon/${icon}.png`;

let gems: Promise<GemInfo[]> | null = null;
/** The gems PoB's gem picker offers, by name. They never change while the app runs. */
export const gemList = () => {
  gems ??= invoke<GemInfo[]>("gem_list").catch((err) => {
    gems = null;
    throw err;
  });
  return gems;
};

export const editSkills = (edit: SkillEdit) => invoke<SkillsChange>("edit_skills", { edit });

/** PoB's Gem Options: how the gem pickers list gems and what a newly added gem starts with. Saved with the build. */
export interface GemOptions {
  /** List the gems that raise `sort_field` the most first. */
  sort_by_dps: boolean;
  /** The output stat the gems are sorted by; one of `SORT_FIELDS`. */
  sort_field: string;
  default_level: DefaultGemLevel;
  /** 0 to 23. */
  default_quality: number;
  show_supports: SupportFilter;
  show_legacy: boolean;
}

export type DefaultGemLevel = "normal_maximum" | "corrupted_maximum" | "character_level";
export type SupportFilter = "all" | "lineage" | "normal";

/** PoB's "Sort gems by DPS" choices (SkillsTab's sortGemTypeList). */
export const SORT_FIELDS: { field: string; label: string }[] = [
  { field: "FullDPS", label: "Full DPS" },
  { field: "CombinedDPS", label: "Combined DPS" },
  { field: "TotalDPS", label: "Hit DPS" },
  { field: "AverageDamage", label: "Average Hit" },
  { field: "TotalDot", label: "DoT DPS" },
  { field: "BleedDPS", label: "Bleed DPS" },
  { field: "IgniteDPS", label: "Ignite DPS" },
  { field: "TotalPoisonDPS", label: "Poison DPS" },
  { field: "TotalEHP", label: "Effective Hit Pool" },
];

/** How each gem would change the sort stat if it were added to a group. */
export interface GemRanking {
  field: string;
  /** The stat as it is now. */
  base: number;
  gems: RankedGem[];
}

export interface RankedGem {
  id: string;
  /** A support that can support one of the group's skills. PoB lists these first. */
  can_support: boolean;
  /** The stat with this gem added; null where PoB doesn't calculate it, because the gem wouldn't change it. */
  value: number | null;
}

/** A gem in a socket group (positions from 0), or any gem as the gem picker would add it. */
export type GemRef = { group: number; gem: number } | { id: string; group?: number };

/** PoB's gem tooltip, line by line as its GemTooltip writes it. */
export interface GemTooltip {
  /** The skill's square icon, for `gemIconUrl`. */
  icon: string | null;
  background: GemBackground | null;
  /** Lineage gems get PoB's unique header. */
  lineage: boolean;
  lines: TooltipLine[];
  /** "Selecting this gem will give you:", for a gem by id with a group. */
  changes: StatChange[] | null;
}

/** The skill's art behind the tooltip: a layer of a PoB atlas (for `gemIconUrl`), the art filling its top-left `width` by `height`. */
export interface GemBackground {
  art: string;
  width: number;
  height: number;
  atlas_width: number;
  atlas_height: number;
}

export type TooltipLine =
  | {
      kind: "text";
      /** PoB's font size in pixels. */
      size: number;
      /** PoB's font: "FONTIN SC", "FONTIN ITALIC", "FONTIN" or "VAR". */
      font: string;
      center: boolean;
      /** On PoB's striped background, as every other stat line is. */
      striped: boolean;
      /** Indented in PoB, as the gem's header details are. */
      indented: boolean;
      runs: { text: string; color: string }[];
    }
  | { kind: "separator"; size: number };

export const gemTooltip = (gem: GemRef) => invoke<GemTooltip>("gem_tooltip", { gem });

export const gemOptions = () => invoke<GemOptions>("gem_options");
export const setGemOptions = (options: GemOptions) => invoke<GemOptions>("set_gem_options", { options });
export const rankGems = (group: number, supports: boolean) => invoke<GemRanking>("rank_gems", { group, supports });

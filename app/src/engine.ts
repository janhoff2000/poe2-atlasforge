// Typed wrappers around the Rust commands in src-tauri/src/main.rs.
// Field names mirror crates/atlasforge-core/src/stats.rs.
import { invoke } from "@tauri-apps/api/core";

export interface CharacterInfo {
  level: number | null;
  class_name: string | null;
  ascendancy: string | null;
  main_skill: string | null;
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

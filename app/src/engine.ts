// The page's way to the engine. Types and commands come from bindings.ts, which is generated from
// the Rust code (the bindings_are_current test in src-tauri/src/main.rs); this file only names them
// as the page uses them and adds what is not a command.
import * as bindings from "./bindings";
import { commands } from "./bindings";

export type TradePreset = bindings.TradePreset;
export type RegexAffixes = bindings.RegexAffixes_Serialize;
export type AllocatedNode = bindings.AllocatedNode_Serialize;
export type ExportOptions = bindings.ExportOptions_Serialize;
export type PlannerExport = bindings.PlannerExport;
export type Attribute = bindings.Attribute;
export type BuildStats = bindings.BuildStats_Serialize;
export type CalcResult = bindings.CalcResult_Serialize;
export type BuildNote = bindings.BuildNote_Serialize;
export type NoteTarget = bindings.NoteTarget;
export type SearchRequest = bindings.SearchRequest_Deserialize;
export type SearchResult = bindings.SearchResult;
export type Calculations = bindings.Calculations_Serialize;
export type CalcSection = bindings.CalcSection_Serialize;
export type CalcCell = bindings.CalcCell_Serialize;
export type CalcControl = bindings.CalcControl;
export type CharacterInfo = bindings.CharacterInfo_Serialize;
export type ChosenNode = bindings.ChosenNode_Serialize;
export type ClassArt = bindings.ClassArt_Serialize;
export type Configuration = bindings.Configuration;
export type ConfigEdit = bindings.ConfigEdit;
export type ConfigField = bindings.ConfigField;
export type Corruption = bindings.Corruption;
export type Decoration = bindings.Decoration;
export type DefaultGemLevel = bindings.DefaultGemLevel;
export type DisplayStat = bindings.DisplayStat_Serialize;
export type Gem = bindings.Gem_Serialize;
export type GemBackground = bindings.GemBackground;
export type GemInfo = bindings.GemInfo_Serialize;
export type GemOptions = bindings.GemOptions;
export type GemRanking = bindings.GemRanking_Serialize;
export type GemRef = bindings.GemRef_Deserialize;
export type GemTooltip = bindings.GemTooltip_Serialize;
export type GrantedBy = bindings.GrantedBy_Serialize;
export type GroupSkill = bindings.GroupSkill_Serialize;
export type ItemComparison = bindings.ItemComparison_Serialize;
export type ItemEdit = bindings.ItemEdit_Deserialize;
export type CatalogItem = bindings.CatalogItem_Serialize;
export type ItemDraft = bindings.ItemDraft_Deserialize;
export type ItemSource = Pick<ItemDraft, "item" | "slot" | "text">;
export type ItemPreview = bindings.ItemPreview_Serialize;
export type ItemEntry = bindings.ItemEntry_Serialize;
export type ItemRef = bindings.ItemRef_Deserialize;
export type ItemSlot = bindings.ItemSlot_Serialize;
export type ItemSummary = bindings.ItemSummary_Serialize;
export type ItemTooltip = bindings.ItemTooltip_Serialize;
export type Items = bindings.Items_Serialize;
export type ItemsChange = bindings.ItemsChange_Serialize;
export type LineState = bindings.LineState;
export type NodeChoice = bindings.NodeChoice_Serialize;
export type NodeClick = bindings.NodeClick_Serialize;
export type NodePreview = bindings.NodePreview;
export type NodeTooltip = bindings.NodeTooltip;
export type PassivePoints = bindings.PassivePoints_Serialize;
export type PointCount = bindings.PointCount_Serialize;
export type RankedGem = bindings.RankedGem_Serialize;
export type SavePrompt = bindings.Prompt_Serialize;
export type SavedBuild = bindings.SavedBuild_Serialize;
export type BuildLibrary = bindings.BuildLibrary_Serialize;
export type SkillEdit = bindings.SkillEdit_Deserialize;
export type Skills = bindings.Skills_Serialize;
export type SkillsChange = bindings.SkillsChange_Serialize;
export type SocketGroup = bindings.SocketGroup_Serialize;
export type Sprite = bindings.Sprite;
export type StatChange = bindings.StatChange_Serialize;
export type SupportFilter = bindings.SupportFilter;
export type TooltipLine = bindings.TooltipLine;
export type TreeAllocation = bindings.TreeAllocation_Serialize;
export type TreeConnector = bindings.TreeConnector_Serialize;
export type TreeEdit = bindings.TreeEdit;
export type TreeLayout = bindings.TreeLayout_Serialize;
export type TreeNode = bindings.TreeNode_Serialize;

export const {
  watchSaves,
  answerSave,
  mcpExecutable,
  checkUpdate,
  downloadUpdate,
  installUpdate,
  optimize,
  setCharacterLevel,
  cancelSearch,
  applyOptimization,
  exportOptions,
  exportCode,
  shareCode,
  plannerPath,
  previewPlanner,
  exportPlanner,
  openPlannerFolder,
  comparisonTree,
  comparisonSearch,
  tradeSearch,
  openTradeSearch,
  priceCheck,
  latestTreeLayout,
  createBuild,
  calculations,
  editCalcs,
  configuration,
  configurationPreview,
  editConfiguration,
  buildLibraries,
  openSavedBuild,
  renameBuild,
  recycleBuild,
  treeLayout,
  nodePreview,
  nodeChoices,
  searchNodes,
  editTree,
  editNote,
  editVariant,
  skills,
  editSkills,
  gemOptions,
  setGemOptions,
  rankGems,
  gemTooltip,
  items,
  itemTooltip,
  itemCatalog,
  itemStatGains,
  compareDrop,
  catalogTooltip,
  itemDraft,
  rankRunes,
  itemBases,
  regexAffixes,
  editItems,
} = commands;

/** Clicks a passive node as in PoB: removes it if allocated, else allocates it with its path. */
export const toggleNode = (id: number, pick?: { choice?: number; attribute?: Attribute }) =>
  commands.toggleNode(id, pick?.choice ?? null, pick?.attribute ?? null);

let gems: Promise<GemInfo[]> | null = null;
/** The gems PoB's gem picker offers, by name. They never change while the app runs. */
export const gemList = () => {
  gems ??= commands.gemList().catch((err: unknown) => {
    gems = null;
    throw err;
  });
  return gems;
};

/** Where the app serves a skill's icon from PoB's art. */
export const gemIconUrl = (icon: string) => `http://pob.localhost/gem-icon/${icon}.png`;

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

export type Comparison = bindings.Comparison_Serialize;
export type Party = bindings.Party;
export type PartyEdit = bindings.PartyEdit;
export const party = commands.party;
export async function inspectSupport(code: string) {
  if (!code.startsWith("https://")) return commands.partyExports(code);
  await buildUrl(code);
  return null;
}
export type CompareEdit = bindings.CompareEdit;
export type CompareRow = bindings.CompareRow_Serialize;

export function describeBuild(build: Pick<CharacterInfo, "level" | "ascendancy" | "class_name">): string {
  const { level, class_name, ascendancy } = build;
  const character = class_name && ascendancy ? `${class_name} (${ascendancy})` : class_name || ascendancy;
  return [level != null && `Level ${level}`, character].filter(Boolean).join(" ");
}

export function filterLibraries(libraries: BuildLibrary[], query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return libraries;
  return libraries.map(library => ({
    ...library,
    builds: library.builds.filter(build =>
      [library.source, build.folder, build.name, describeBuild(build), build.class_name, build.ascendancy]
        .join(" ").toLowerCase().includes(needle)
    ),
  })).filter(library => library.builds.length || library.error);
}

function buildUrl(code: string) {
  return commands.buildUrl(code.split(/[?#]/)[0]);
}

export async function resolveCode(input: string) {
  const code = input.trim();
  if (!code.startsWith("https://")) return code;
  const url = await buildUrl(code);
  const response = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(15000) })
    .catch((err: unknown) => { throw new Error("Could not download the build. Paste the PoB code directly. " + String(err)); });
  if (!response.ok) throw new Error("The build site returned " + response.status + ". Paste the PoB code directly.");
  return response.text();
}

export async function loadBuild(code: string) {
  return commands.loadBuild(await resolveCode(code));
}

export async function compare(view: string, edit: CompareEdit) {
  return commands.compare(view, edit.action === "import" ? { ...edit, code: await resolveCode(edit.code) } : edit);
}

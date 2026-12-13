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

export interface CalcResult {
  stats: BuildStats;
  elapsed_ms: number;
}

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

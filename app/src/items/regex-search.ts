import { literal, modifierTerms, vendorRegex } from "./vendor-regex";
import type { Mod } from "./regex-catalog";

export const tabs = ["Vendor", "Waystones", "Tablets", "Relics", "Items"] as const;
export type Tab = typeof tabs[number];
export const tabletTypes = ["Irradiated", "Ritual", "Delirium", "Breach", "Abyss", "Temple", "Overseer", "Expedition"];
export const yields = ["Item rarity", "Pack size", "Monster rarity", "Monster effectiveness", "Waystone drop chance"];
const yieldTokens = ["m rar", "k s", "r rar", "r ef", "p c"];
export const rarities = ["Rare", "Magic", "Normal"];
export type Picked = { exclude: boolean; values: string[] };
export type Search = {
  fields: Record<string, string>;
  picks: Record<string, Picked>;
  groups: { terms: string[]; all: boolean }[];
  mode: number;
  custom: string;
};

export function blank(): Search {
  return { fields: {}, picks: {}, groups: [{ terms: [], all: false }], mode: 0, custom: "" };
}

function either(parts: string[]) {
  return parts.length === 1 ? parts[0] : "(" + parts.join("|") + ")";
}

function digit(low: number, high: number) {
  if (low === high) return String(low);
  if (!low && high === 9) return "\\d";
  return "[" + low + "-" + high + "]";
}

function interval(low: string, high: string): string {
  if (low === high) return low;
  if (low.length === 1) return digit(+low, +high);
  if (low[0] === high[0]) return low[0] + interval(low.slice(1), high.slice(1));
  const parts: string[] = [];
  let start = +low[0], end = +high[0];
  const rest = low.length - 1;
  if (+low.slice(1) > 0) parts.push(String(start++) + interval(low.slice(1), "9".repeat(rest)));
  if (!/^9+$/.test(high.slice(1))) parts.push(String(end--) + interval("0".repeat(rest), high.slice(1)));
  if (start <= end) parts.push(digit(start, end) + "\\d".repeat(rest));
  return either(parts);
}

export function range(low: number, high: number) {
  if (!Number.isInteger(low) || !Number.isInteger(high) || low < 0 || low > high || high > 999999) {
    throw new Error("Check the range. Use whole numbers with the minimum first.");
  }
  const parts = [];
  for (let n = low; n <= high;) {
    const end = Math.min(high, 10 ** String(n).length - 1);
    parts.push(interval(String(n), String(end)));
    n = end + 1;
  }
  return either(parts);
}

function group(terms: string[], all: boolean, exclude = false) {
  if (!terms.length) return "";
  return '"' + (exclude ? "!" : "") + [...new Set(terms)].join(all ? '" "' : "|") + '"';
}

function minimumRoll(value: string) {
  const [whole, fraction] = String(+value).split(".");
  const higher = range(Math.ceil(+value), 9999) + "(\\.\\d+)?";
  if (!fraction) return higher;
  const parts = [fraction];
  for (let i = 0; i < fraction.length; i++) {
    if (fraction[i] !== "9") parts.push(fraction.slice(0, i) + digit(+fraction[i] + 1, 9));
  }
  return either([whole + "\\." + either(parts) + "\\d*", higher]);
}

function itemPatterns(mod: Mod, values: string[]) {
  if (!values.some(Boolean)) return modifierTerms(mod.label)
    .map(t => vendorRegex([t], false).slice(1, -1).replaceAll("#", "\\d+(\\.\\d+)?"));
  let i = 0;
  return mod.label.split(" / ").map(line => line.split("#").map((part, index) => {
    if (!index) return literal(part.toLowerCase());
    const min = values[i++];
    const start = index === 1 && line.startsWith("#") ? "^" : "";
    return start + (min ? minimumRoll(min) : "\\d+(\\.\\d+)?") + "(\\([^)]*\\))?" + literal(part.toLowerCase());
  }).join(""));
}

export function modPattern(mod: Mod, pick: Picked, round: boolean) {
  if (mod.tiers) return itemPatterns(mod, pick.values).join("|");
  const min = pick.values[0];
  if (!min || !mod.range) return mod.pattern;
  const max = Number(mod.range.split("-")[1]);
  const roll = "(^| )[+-]?" + range(round ? Math.floor(+min / 10) * 10 : +min, max) + "\\b";
  const first = mod.label.indexOf("#");
  const prefix = mod.label.slice(0, first).toLowerCase();
  if (prefix.includes(mod.pattern.replace("^", ""))) return mod.pattern + ".*" + roll;
  return roll + ".*" + mod.pattern;
}

export function buildRegex(tab: Tab, s: Search, mods: Mod[]) {
  const f = s.fields;
  const out: string[] = [];
  const addRange = (a: string, b: string, min: number, max: number, before: string, after = "\\b") => {
    if (!f[a] && !f[b]) return;
    const low = f[a] ? +f[a] : min, high = f[b] ? +f[b] : max;
    if (low < min || high > max) throw new Error(a + " and " + b + " must be between " + min + " and " + max + ".");
    out.push(group([before + range(low, high) + after], false));
  };
  if (tab === "Vendor") {
    const queries = s.groups.map(g => vendorRegex(g.terms, g.all)).filter(Boolean);
    out.push(...queries);
    addRange("Item min", "Item max", 1, 100, "m level: ");
    addRange("Required min", "Required max", 1, 100, "s: level ");
  }
  if (tab === "Waystones") {
    addRange("Min tier", "Max tier", 1, 16, "er ", "\\)");
    addRange("Min revives", "Max revives", 0, 6, "le: ", "");
    if (f.Corruption) out.push(f.Corruption === "Corrupted" ? "corr" : "!corr");
    if (f.Delirious) out.push("delir");
    yields.forEach((key, index) => {
      if (f[key]) out.push(group([yieldTokens[index] + ".*\\b" + range(f.Round ? Math.floor(+f[key] / 10) * 10 : +f[key], 999) + "%"], false));
    });
  }
  if (tab === "Tablets") {
    const types = tabletTypes.filter(t => f[t]).map(t => t.toLowerCase() + " tablet");
    out.push(group(types, false));
    if (f.Uses) out.push(group(["\\b" + range(+f.Uses, 18) + " us"], false));
  }
  if (tab === "Waystones" || tab === "Tablets") {
    out.push(group(rarities.filter(r => f[r]).map(r => "y: " + r[0].toLowerCase()), false));
    if (f["Price in regex"] || f["Price in trade"]) {
      const prices = range(+(f.Min || 0), +(f.Max || 999));
      if (f["Price in regex"]) out.push(group(["\\s" + prices + " " + (f.Currency || "exalted")], false));
    }
  }
  const chosen = mods.filter(m => s.picks[m.id]);
  const tokens = (rows: Mod[]) => rows.flatMap(m => m.tiers && s.mode === 1
    ? itemPatterns(m, s.picks[m.id].values)
    : modPattern(m, s.picks[m.id], !!f.Round));
  const included = chosen.filter(m => !s.picks[m.id].exclude);
  if (s.mode === 2) {
    for (const kind of new Set(included.map(m => m.kind))) out.push(group(tokens(included.filter(m => m.kind === kind)), false));
  } else out.push(group(tokens(included), s.mode === 1));
  out.push(group(tokens(chosen.filter(m => s.picks[m.id].exclude)), false, true));
  out.push(s.custom.trim());
  return out.filter(Boolean).join(" ");
}

export function tradeLink(tab: Tab, s: Search, mods: Mod[]) {
  const f = s.fields;
  const types = tabletTypes.filter(t => f[t]);
  const rarity = rarities.filter(t => f[t]);
  const filters: Record<string, object> = {
    type_filters: { filters: {
      category: { option: tab === "Waystones" ? "map.waystone" : "map.tablet" },
      rarity: rarity.length === 1 ? { option: rarity[0].toLowerCase() } : undefined,
    } },
  };
  const bounds = (min?: string, max?: string) => min || max ? { min: min ? +min : undefined, max: max ? +max : undefined } : undefined;
  if (tab === "Waystones") {
    filters.map_filters = { filters: {
      map_tier: bounds(f["Min tier"], f["Max tier"]), map_packsize: bounds(f["Pack size"]),
      map_iir: bounds(f["Item rarity"]), map_bonus: bounds(f["Waystone drop chance"]),
    } };
    if (f.Corruption) filters.misc_filters = { filters: { corrupted: { option: String(f.Corruption === "Corrupted") } } };
  }
  if (f["Price in trade"]) filters.trade_filters = { filters: { price: { option: f.Currency || "exalted", ...bounds(f.Min, f.Max) } } };
  const stats: object[] = [];
  for (const exclude of [false, true]) {
    const rows = mods.filter(m => s.picks[m.id]?.exclude === exclude).map(m => {
      const min = s.picks[m.id].values[0];
      const negative = ["3376488707","941368244","1345835998","2282052746","3350944114"].includes(m.id);
      return { id: "explicit.stat_" + m.id, value: min ? (negative ? { max: -Number(min) } : { min: Number(min) }) : undefined };
    });
    if (rows.length) stats.push({ type: exclude ? "not" : s.mode ? "and" : "count", filters: rows, value: !exclude && !s.mode ? { min: 1 } : undefined });
  }
  if (f.Delirious) stats.push({ type: "and", filters: [{ id: "enchant.stat_1715784068" }] });
  if (f.Uses) stats.push({ type: "and", filters: [{ id: "pseudo.pseudo_number_of_uses_remaining", value: { min: +f.Uses } }] });
  const type = types.length === 1 ? types[0] + " Tablet" : undefined;
  const query = { status: { option: f["Price in trade"] ? "securable" : "online" }, filters, stats, type };
  return "https://www.pathofexile.com/trade2/search/poe2/" + encodeURIComponent(f.League?.trim() || "Standard") +
    "?q=" + encodeURIComponent(JSON.stringify({ query, sort: { price: "asc" } }));
}

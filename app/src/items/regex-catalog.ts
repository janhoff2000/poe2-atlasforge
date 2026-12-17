import maps from "./map-mods.json";
import type { RegexAffixes } from "@/engine";

export type Mod = {
  id: string;
  kind: string;
  label: string;
  pattern: string;
  range: string;
  tiers?: string[][];
  group?: string | null;
};

function relics(kind: string, rows: [string, string, string][]): Mod[] {
  return rows.map(([label, range, pattern]) => ({ kind, label, range, pattern, id: label }));
}

export const catalogs = {
  Waystones: maps.filter(m => m.kind === "Waystones"),
  Tablets: maps.filter(m => m.kind === "Tablets"),
  Relics: [
    ...relics("Prefix", [
      ["#% increased maximum Life", "5-25", "m life$"],
      ["#% increased maximum Honour", "9-45", "m honour$"],
      ["#% increased Honour restored", "6-45", "honour restored"],
      ["Gain # Sacred Water at the start of the Trial", "30-59", "water at the start"],
      ["#% increased Armour, Evasion and Energy Shield", "20-70", "armour, evasion"],
      ["Traps deal #% reduced Damage", "5-10", "traps deal"],
      ["#% increased Movement Speed", "3-10", "ed movement"],
      ["Rare Monsters take #% increased Damage", "11-30", "rare monsters take"],
      ["Bosses take #% increased Damage", "11-30", "bosses take"],
      ["The Merchant has an additional Choice", "", "additional choice"],
      ["Monsters take #% increased Damage", "11-30", "^monsters take"],
      ["When you gain a Key, #% chance to gain another", "7-16", "gain another"],
      ["#% chance if you were to lose all your Honour to have 1 Honour instead", "5-12", "lose all your honour"],
      ["#% chance for each of your Keys to upgrade on completing a Floor", "3-9", "keys to upgrade"],
    ]),
    ...relics("Suffix", [
      ["Monsters have #% chance to drop double Sacred Water", "5-15", "monsters have"],
      ["Fountains have #% chance to grant double Sacred Water", "5-15", "fountains have"],
      ["#% increased quantity of Relics dropped by Monsters", "6-20", "of relics"],
      ["+# metres to Dodge Roll distance", "", "roll distance"],
      ["#% reduced Slowing Potency of Debuffs on You", "8-20", "slowing potency"],
      ["Hits against you have #% reduced Critical Damage Bonus", "12-25", "hits against"],
      ["+#% to Honour Resistance", "8-40", "o ho"],
      ["#% increased quantity of Keys dropped by Monsters", "6-25", "of keys"],
      ["#% reduced Merchant Prices", "6-10", "merchant prices"],
      ["Restore # Honour on killing a Boss", "40-150", "on killing a boss"],
      ["Restore # Honour on venerating a Maraketh Shrine", "25-75", "on venerating"],
      ["# additional Rooms are revealed on the Trial Map", "1-4", "rooms? (is|are) revealed"],
      ["Gain # Sacred Water when you complete a Room", "11-30", "water when"],
      ["Restore # Honour on room completion", "10-30", "room completion"],
      ["#% chance to avoid gaining an Affliction", "6-15", "avoid gaining"],
      ["Restore # Honour on picking up a Key", "25-75", "picking up"],
      ["+#% to Maximum Honour Resistance", "2-5", "m honour res"],
    ]),
  ],
};

export const rollToken = /\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|\d+(?:\.\d+)?/g;

export function itemMods(data: RegexAffixes): Mod[] {
  const found = new Map<string, Mod>();
  for (const { kind, lines, group } of [...data.mods].sort((a, b) => b.level - a.level)) {
    const label = lines.join(" / ").replace(rollToken, "#");
    if (!label || label.includes('"')) continue;
    const id = kind + ":" + label;
    const mod: Mod = found.get(id) ?? { id, label, group, kind, pattern: "", range: "", tiers: [] };
    if (!mod.tiers?.some(row => row.join("/") === lines.join("/"))) mod.tiers?.push(lines);
    found.set(id, mod);
  }
  return [...found.values()].sort((a, b) => a.label.localeCompare(b.label));
}

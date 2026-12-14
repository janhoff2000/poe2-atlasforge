import { expect, test } from "bun:test";
import { runeGroups, type Rune } from "../src/items/rune-catalog";

function rune(name: string, category: string, ...lines: string[]): Rune {
  return { name, category, lines, limit: null, level: 1 };
}

const choices = [
  rune("None", "None"),
  rune("Idol of Oak", "Idol", "Life"),
  rune("Iron Rune", "Rune", "16% increased Physical Damage"),
  rune("Core of Frost", "SoulCore", "Cold Resistance", "Bonded: Maximum Life"),
  rune("Body Rune", "Rune", "Leeches 6% of Physical Damage as Life"),
];

test("socket search combines category, name and individual effect lines", () => {
  expect(runeGroups(choices, "  soul FROST resist life ", null)).toEqual([["Soul Cores", [choices[3]]]]);
  expect(runeGroups(choices, "phys 16%", null)).toEqual([["Runes", [choices[2]]]]);
  expect(runeGroups(choices, "phys cold", null)).toEqual([]);
});

test("socket groups retain category order and use engine ranks within search results", () => {
  const groups = runeGroups(choices, "", null);
  expect(groups?.map(([label]) => label)).toEqual(["Runes", "Soul Cores", "Idols"]);
  expect(groups?.[0][1]).toEqual([choices[4], choices[2]]);
  expect(runeGroups(choices, "damage", ["Iron Rune", "Body Rune"])).toEqual([["Runes", [choices[2], choices[4]]]]);
});

test("socket search combines alternatives, exclusions and exact phrases", () => {
  expect(runeGroups(choices, 'iron|body "physical damage" !life', null)).toEqual([["Runes", [choices[2]]]]);
  expect(runeGroups(choices, '"Soul Cores" | idol !"maximum life"', null)).toEqual([["Idols", [choices[1]]]]);
  expect(runeGroups(choices, '"iron damage"', null)).toEqual([]);
});

test("socket regex searches names and stats and reports malformed expressions", () => {
  expect(runeGroups(choices, '/^(iron|body) rune$/ !/leeches/', null)).toEqual([["Runes", [choices[2]]]]);
  expect(runeGroups(choices, '\\d+% increased', null)).toEqual([["Runes", [choices[2]]]]);
  expect(runeGroups(choices, '/[/', null)).toBeNull();
  expect(runeGroups(choices, '"["', null)).toEqual([]);
});

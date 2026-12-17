import { expect, test } from "bun:test";
import { initialModifiers, modifierTerms, toggleTerms, vendorRegex } from "../src/items/vendor-regex";

test("vendor searches match other rolls of the recommended stat", () => {
  const terms = modifierTerms("Adds 10 to 21 Fire Damage to Attacks / +32 to Strength");
  const pattern = new RegExp(vendorRegex(terms, false).slice(1, -1), "i");
  expect(pattern.test("Adds 1 to 5 Fire Damage to Attacks")).toBe(true);
  expect(pattern.test("Adds 1 to 5 Cold Damage to Attacks")).toBe(false);
  expect(pattern.test("+12 to Strength")).toBe(true);
  expect(modifierTerms("+43% to Cold Resistance")).toEqual(["cold resistance"]);
  expect(modifierTerms("25% increased Movement Speed")).toEqual(["movement speed"]);
});

test("quick selection keeps the leading stats in order and quotes each required term", () => {
  const terms = initialModifiers(["+130 to maximum Life", "+10 to maximum Life", "+32 to Strength", "+43% to Fire Resistance", "+20 to Dexterity"]).flatMap(modifierTerms);
  expect(vendorRegex(terms, false)).toBe('"re res|o (all a|str)|\\d.+m life"');
  expect(vendorRegex(terms, true)).toBe('"re res" "o (all a|str)" "\\d.+m life"');
  expect(toggleTerms(terms, ["strength"])).toEqual(["maximum life", "fire resistance"]);
  expect(vendorRegex([], false)).toBe("");
});

test("live vendor examples for helmet stats and speed rolls", () => {
  const helmet = ["cold resistance", "maximum life", "chaos resistance"];
  expect(vendorRegex(helmet, false)).toBe('"(ld|os) res|\\d.+m life"');
  expect(vendorRegex(helmet, true)).toBe('"ld res" "os res" "\\d.+m life"');
  expect(vendorRegex(["20% movement speed", "maximum life"], true)).toBe('"20% i.+mov" "\\d.+m life"');
  expect(vendorRegex(["movement speed", "maximum life"], false)).toBe('"\\d+% i.+mov|\\d.+m life"');
  expect(vendorRegex(["+1 (test)"], false)).toBe('"\\+1 \\(test\\)"');
});

test("crossbow searches distinguish flat and percentage damage", () => {
  const flat = modifierTerms("Adds 10 to 306 Lightning Damage");
  const pattern = new RegExp(vendorRegex(flat, false).slice(1, -1), "i");
  expect(pattern.test("Adds 1 to 25 Lightning Damage")).toBe(true);
  expect(pattern.test("50% increased Lightning Damage")).toBe(false);
  expect(pattern.test("+25% to Lightning Resistance")).toBe(false);
  const increased = new RegExp(vendorRegex(modifierTerms("175% increased Physical Damage"), false).slice(1, -1), "i");
  expect(increased.test("65% increased Physical Damage")).toBe(true);
  expect(increased.test("Adds 10 to 25 Physical Damage")).toBe(false);
});

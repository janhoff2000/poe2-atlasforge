import { expect, test } from "bun:test";
import type { GemInfo, GemOptions, GemRanking } from "../src/engine";
import { gemCatalog, supportPreference, supportSelection } from "../src/skills/gem-catalog";

const options: GemOptions = {
  sort_by_dps: false,
  sort_field: "CombinedDPS",
  default_level: "character_level",
  default_quality: 0,
  show_supports: "all",
  show_legacy: false,
};

const settings = { weaponIcons: { Sword: "sword", Bow: "bow", Mace: "mace" }, options, characterLevel: 20, supports: false, search: "", selectedFilters: [], order: "name" } as const;

function gem(name: string, attrs: Partial<GemInfo> = {}): GemInfo {
  return {
    id: name,
    name,
    support: false,
    lineage: false,
    legacy: false,
    color: null,
    game_id: null,
    icon: null,
    max_level: 20,
    required_level: 1,
    gem_type: null,
    tags: "",
    tier: null,
    weapons: [],
    persistent: false,
    reserves_spirit: false,
    ...attrs,
  };
}

test("counts apply the search, options and selections in other sections", () => {
  const gems = [
    gem("Lava Strike", { tags: "Fire, Melee", weapons: ["One Hand Mace", "Two Hand Mace"], gem_type: "Attack" }),
    gem("Fiery Invocation", { tags: "Fire, AoE", gem_type: "Spell", reserves_spirit: true }),
    gem("Flammable Ancestor", { tags: "Fire", legacy: true }),
    gem("Magma Wave", { tags: "Fire", required_level: 30 }),
    gem("Fire Support", { tags: "Fire", support: true }),
    gem("Ice Wave", { tags: "Cold", gem_type: "Spell" }),
  ];
  const { categories, sections } = gemCatalog(gems, null, { ...settings, search: "  FIRE  ", selectedFilters: ["Mace"] });
  expect(Object.fromEntries(categories.flatMap(({ entries }) => entries.map(({ name, count }) => [name, count])))).toEqual({
    All: 2,
    Spirit: 0,
    Mace: 1,
    Spell: 0,
    Attack: 1,
    Melee: 1,
    AoE: 0,
    Fire: 1,
    Cold: 0,
  });
  expect(sections.flatMap(({ gems }) => gems.map(({ name }) => name))).toEqual(["Lava Strike"]);
  expect(gemCatalog(gems, null, { ...settings, search: "mace   fire" }).sections[0]?.gems).toEqual([gems[0]]);
  expect(gemCatalog(gems, null, { ...settings, search: "SPELL spirit" }).sections[0]?.gems).toEqual([gems[1]]);
});

test("filters accept alternatives within a section and require a match in every selected section", () => {
  const gems = [
    gem("Arrow", { weapons: ["Bow"], tags: "Lightning, Projectile" }),
    gem("Blade", { weapons: ["One Hand Sword"], tags: "Lightning, Cold, Projectile" }),
    gem("Hammer", { weapons: ["One Hand Mace"], tags: "Lightning, Projectile" }),
    gem("Frost", { weapons: ["Bow"], tags: "Cold, Projectile" }),
    gem("Strike", { weapons: ["One Hand Sword"], tags: "Lightning, Melee" }),
    gem("Flame", { weapons: ["One Hand Mace"], tags: "Fire, Melee" }),
  ];
  const { categories, sections } = gemCatalog(gems, null, {
    ...settings, selectedFilters: ["Sword", "Bow", "Lightning", "Projectile"],
  });
  expect(sections[0].gems.map((entry) => entry.name)).toEqual(["Arrow", "Blade"]);
  const rows = categories.flatMap(({ entries }) => entries);
  expect(rows.filter((entry) => entry.checked).map((entry) => entry.name)).toEqual(["Bow", "Sword", "Projectile", "Lightning"]);
  expect(Object.fromEntries(rows.map(({ name, count }) => [name, count]))).toEqual({
    All: 6, Bow: 1, Sword: 1, Mace: 1, Lightning: 2, Cold: 2, Fire: 0, Melee: 1, Projectile: 2,
  });
});

test("weapon families precede skill filters and named requirements stay separate", () => {
  const gems = [
    gem("Sword skill", { weapons: ["One Hand Sword"], gem_type: "Attack" }),
    gem("Companion", { weapons: ["The Unborn Lich"], persistent: true }),
    gem("Bow skill", { weapons: ["Bow"], tags: "Cold", reserves_spirit: true }),
  ];
  const { categories } = gemCatalog(gems, null, settings);
  expect(categories.map(({ heading, entries }) => [heading, entries.map(({ name }) => name)])).toEqual([
    ["", ["All"]],
    ["Weapons", ["Bow", "Sword"]],
    ["Skill types", ["Spirit", "Attack"]],
    ["Damage types", ["Cold"]],
    ["Mechanics", ["Persistent"]],
    ["Other requirements", ["The Unborn Lich"]],
  ]);
});

test("category art stays the same when the example gem is filtered out", () => {
  const fireball = gem("Fireball", { tags: "Fire", icon: "fireball" });
  const support = gem("Fire Infusion", { tags: "Fire", support: true });
  for (const supports of [true, false]) {
    const { categories } = gemCatalog([fireball, support], null, { ...settings, supports, search: "infusion" });
    const fire = categories.flatMap(({ entries }) => entries).find(({ name }) => name === "Fire");
    expect(fire?.example).toBe(fireball);
    expect(fire?.count).toBe(supports ? 1 : 0);
  }
});

test("tier order is ascending, with Lineage and gems without a tier at the end", () => {
  const gems = [
    gem("A", { support: true, tier: 3 }),
    gem("B", { support: true, tier: 1 }),
    gem("C", { support: true, lineage: true }),
    gem("D", { support: true }),
    gem("E", { support: true, tier: 1 }),
  ];
  const { sections } = gemCatalog(gems, null, { ...settings, supports: true, order: "tier" });
  expect(sections.map(({ heading, gems }) => [heading, gems.map(({ id }) => id)])).toEqual([
    ["Tier 1", ["B", "E"]],
    ["Tier 3", ["A"]],
    ["Lineage", ["C"]],
    ["No tier", ["D"]],
  ]);
});

test("saved support preferences are visible filters that can be cleared or combined", () => {
  const gems = [gem("A", { support: true }), gem("B", { support: true, lineage: true })];
  const saved = { ...options, show_supports: "normal" } as const;
  const browse = (selectedFilters: string[]) => gemCatalog(gems, null, {
    ...settings, supports: true, options: saved, selectedFilters,
  });
  const filtered = browse(supportSelection(saved.show_supports));
  expect(filtered.sections[0].gems).toEqual([gems[0]]);
  expect(filtered.categories[1].entries.map(({ name, checked }) => [name, checked])).toEqual([
    ["Lineage", false], ["Normal", true],
  ]);
  expect(browse([]).sections[0].gems).toEqual(gems);
  expect(supportPreference(["Lineage", "Normal"])).toBe("all");
  expect(supportPreference(["Lineage", "Fire"])).toBe("lineage");
  expect(supportPreference([])).toBe("all");
});

test("skill impact separates equal values from missing calculations", () => {
  const gems = [gem("Missing"), gem("Same"), gem("Major gain"), gem("Minor gain"), gem("Loss"), gem("Unavailable")];
  const ranking: GemRanking = {
    field: "CombinedDPS",
    base: 100,
    gems: [
      { id: "Major gain", can_support: false, value: 130 },
      { id: "Minor gain", can_support: false, value: 110 },
      { id: "Same", can_support: false, value: 100 },
      { id: "Loss", can_support: false, value: 80 },
      { id: "Unavailable", can_support: false, value: null },
    ],
  };
  const { sections } = gemCatalog(gems, ranking, { ...settings, order: "impact" });
  expect(sections.map(({ heading, gems }) => [heading, gems.map(({ id }) => id)])).toEqual([
    ["Increases", ["Major gain", "Minor gain"]],
    ["No change", ["Same"]],
    ["Decreases", ["Loss"]],
    ["Impact not calculated", ["Missing", "Unavailable"]],
  ]);
});

test("supports use the engine's compatibility and keep untested entries separate", () => {
  const gems = [gem("Unfitting", { support: true }), gem("Fitting", { support: true }), gem("Unknown", { support: true })];
  const ranking: GemRanking = {
    field: "CombinedDPS",
    base: 100,
    gems: [
      { id: "Unfitting", can_support: false, value: null },
      { id: "Fitting", can_support: true, value: 120 },
    ],
  };
  const { sections } = gemCatalog(gems, ranking, { ...settings, supports: true });
  expect(sections.map(({ heading, gems }) => [heading, gems.map(({ id }) => id)])).toEqual([
    ["Can support this skill", ["Fitting"]],
    ["Can't support this skill", ["Unfitting"]],
    ["Compatibility not checked", ["Unknown"]],
  ]);
});

import type { GemInfo, GemOptions, GemRanking, SupportFilter } from "@/engine";

const supportTypes = { lineage: "Lineage", normal: "Normal" };

export function supportSelection(filter: SupportFilter): string[] {
  return filter === "all" ? [] : [supportTypes[filter]];
}

export function supportPreference(filters: readonly string[]): SupportFilter {
  const lineage = filters.includes(supportTypes.lineage);
  const normal = filters.includes(supportTypes.normal);
  return lineage === normal ? "all" : lineage ? "lineage" : "normal";
}

type Settings = {
  weaponIcons: Record<string, string>;
  options: GemOptions;
  characterLevel: number | null;
  supports: boolean;
  search: string;
  selectedFilters: readonly string[];
  order: "name" | "tier" | "impact";
};

function offeredByOptions(gem: GemInfo, options: GemOptions, characterLevel: number | null): boolean {
  if (gem.legacy && !options.show_legacy) return false;
  if (options.default_level === "character_level" && characterLevel !== null && gem.required_level > characterLevel) return false;
  return true;
}

function weaponFamilies(requirements: string[]): string[] {
  return requirements.flatMap((weapon) => {
    if (weapon === "Dagger & Parrying Shield") return ["Dagger", "Shield"];
    if (weapon === "Any Shield" || weapon === "Armoured Shield") return ["Shield"];
    if (weapon.startsWith("Any ")) return [];
    return [weapon.replace(/^(One|Two) Hand /, "").replace(/^Dual (.+)s$/, "$1")];
  });
}

function compareNames(left: GemInfo, right: GemInfo): number {
  return left.name.localeCompare(right.name) || left.id.localeCompare(right.id);
}

function compareTiers(left: GemInfo, right: GemInfo): number {
  const leftTier = left.lineage ? null : left.tier;
  const rightTier = right.lineage ? null : right.tier;
  return (leftTier ?? Infinity) - (rightTier ?? Infinity) || Number(right.lineage) - Number(left.lineage) || compareNames(left, right);
}

export function gemCatalog(gems: GemInfo[], ranking: GemRanking | null, settings: Settings) {
  const { options, characterLevel, supports, search, selectedFilters, order } = settings;
  const words = search.toLowerCase().split(/\s+/);
  const weaponCategories = new Set<string>();
  const available = new Set(["All", ...selectedFilters]);
  const matches: { gem: GemInfo; tags: Set<string> }[] = [];
  for (const gem of gems) {
    if (gem.support !== supports || !offeredByOptions(gem, options, characterLevel)) continue;
    const categories = new Set(gem.tags.split(",").map((tag) => tag.trim()));
    if (gem.gem_type) categories.add(gem.gem_type);
    if (supports) {
      categories.add(gem.lineage ? supportTypes.lineage : supportTypes.normal);
    } else {
      if (gem.reserves_spirit) categories.add("Spirit");
      if (gem.persistent) categories.add("Persistent");
      for (const weapon of weaponFamilies(gem.weapons)) {
        categories.add(weapon);
        weaponCategories.add(weapon);
      }
    }
    const haystack = [gem.name, ...gem.weapons, ...categories].join(" ").toLowerCase();
    for (const name of categories) available.add(name);
    if (words.every((word) => haystack.includes(word))) matches.push({ gem, tags: categories });
  }

  const byName = new Map(gems.map((gem) => [gem.name, gem]));
  const filters = (heading: string, names: string[], examples: Record<string, string> = {}) => ({
    heading,
    entries: names.filter((name) => available.has(name)).map((name) => ({
      name,
      count: name === "All" ? matches.length : 0,
      checked: name === "All" ? selectedFilters.length === 0 : selectedFilters.includes(name),
      example: byName.get(examples[name]),
    })),
  });
  const illustrated = (heading: string, examples: Record<string, string>) => filters(heading, Object.keys(examples), examples);
  const categories = [
    filters("", ["All"]),
    supports
      ? illustrated("Supports", { [supportTypes.lineage]: "Kaom's Madness", [supportTypes.normal]: "Brutality I" })
      : filters("Weapons", Object.keys(settings.weaponIcons).sort()),
    illustrated("Skill types", {
      Spirit: "Ghost Dance", Spell: "Archmage", Attack: "Sunder", Minion: "Raise Zombie",
      Melee: "Boneshatter", Projectile: "Rain of Arrows", AoE: "Ice Nova",
    }),
    illustrated("Damage types", {
      Physical: "Blood Hunt", Fire: "Fireball", Cold: "Frostbolt", Lightning: "Arc", Chaos: "Contagion",
    }),
    illustrated("Mechanics", {
      Persistent: "Wind Dancer", Duration: "Temporal Chains", Trigger: "Cast on Critical",
      Totem: "Ancestral Warrior Totem", Curse: "Enfeeble",
    }),
    filters("Other requirements", [...weaponCategories].filter((name) => !Object.hasOwn(settings.weaponIcons, name)).sort(), {
      "The Unborn Lich": "Soul Crystal: {0}",
    }),
  ].filter(({ entries }) => entries.length > 0);

  const facets = categories.filter(({ heading }) => heading).map(({ entries }) => ({
    entries,
    choices: entries.filter((entry) => entry.checked),
  }));
  const selected: GemInfo[] = [];
  for (const { gem, tags } of matches) {
    const missed = facets.filter(({ choices }) => choices.length && !choices.some(({ name }) => tags.has(name)));
    if (!missed.length) selected.push(gem);
    if (missed.length > 1) continue;
    for (const { entries } of missed.length ? missed : facets) {
      for (const entry of entries) {
        if (tags.has(entry.name)) entry.count++;
      }
    }
  }

  const ranked = new Map(ranking?.gems.map((gem) => [gem.id, gem]));
  const value = (gem: GemInfo) => ranked.get(gem.id)?.value ?? null;
  const groups = new Map<string, GemInfo[]>();
  const add = (heading: string, gem: GemInfo) => {
    const group = groups.get(heading);
    if (group) group.push(gem);
    else groups.set(heading, [gem]);
  };

  if (order === "tier") {
    selected.sort(compareTiers);
    for (const gem of selected) add(gem.lineage ? "Lineage" : gem.tier === null ? "No tier" : `Tier ${gem.tier}`, gem);
  } else {
    selected.sort((left, right) => {
      if (order === "impact") {
        const a = value(left) ?? Number.NEGATIVE_INFINITY;
        const b = value(right) ?? Number.NEGATIVE_INFINITY;
        if (a !== b) return b - a;
      }
      return compareNames(left, right);
    });
    if (supports && ranking) {
      groups.set("Can support this skill", []);
      groups.set("Can't support this skill", []);
      groups.set("Compatibility not checked", []);
      for (const gem of selected) {
        const fit = ranked.get(gem.id)?.can_support;
        add(fit === undefined ? "Compatibility not checked" : fit ? "Can support this skill" : "Can't support this skill", gem);
      }
    } else if (order === "impact" && ranking) {
      for (const gem of selected) {
        const impact = value(gem);
        const heading = impact === null ? "Impact not calculated" : impact > ranking.base ? "Increases" : impact < ranking.base ? "Decreases" : "No change";
        add(heading, gem);
      }
    } else {
      groups.set(supports ? "Supports" : "Skill gems", selected);
    }
  }

  const sections = Array.from(groups, ([heading, entries]) => ({ heading, gems: entries })).filter((section) => section.gems.length > 0);
  return { categories, sections };
}

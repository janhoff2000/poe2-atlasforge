const rolls = [10, 15, 20, 25, 30].map(speed => speed + "% movement speed");

export const groups = {
  Properties: ["quality", "sockets", "rare", "magic", "normal"],
  Movement: ["movement speed", ...rolls],
  Defences: ["maximum life", "maximum mana", "maximum energy shield", "armour", "evasion rating", "block chance", "life regeneration", "life per second"],
  Resistances: ["fire resistance", "cold resistance", "lightning resistance", "chaos resistance", "all elemental resistances"],
  Damage: ["physical damage", "fire damage", "cold damage", "lightning damage", "chaos damage", "spell damage", "elemental damage", "attack speed", "cast speed", "critical hit chance", "critical damage bonus", "accuracy rating"],
  Skills: ["level of all", ...["minion", "melee", "spell", "fire spell", "cold spell", "lightning spell", "chaos spell", "physical spell", "projectile"].map(tag => "level of all " + tag + " skills"), "minions", "spirit", "projectile speed", "area of effect", "skill effect duration"],
  Utility: ["rarity of items", "strength", "dexterity", "intelligence", "all attributes", "charm slots"],
  Jewellery: ["amulets", "rings", "belts"],
  "One-handed": ["claws", "daggers", "wands", "one hand maces", "one hand swords", "one hand axes", "flails", "sceptres"],
  "Two-handed": ["bows", "staves", "two hand maces", "two hand swords", "two hand axes", "quarterstaves", "spears", "crossbows", "talismans"],
  Equipment: ["gloves", "boots", "body armours", "helmets", "quivers", "foci", "shields", "bucklers", "traps"],
};

const classes = new Map([...groups.Jewellery, ...groups["One-handed"], ...groups["Two-handed"], ...groups.Equipment]
  .map(name => [name, name === "foci" ? "foci" : name.replace(/s$/, "")]));
const resistances = new Map([
  ["fire resistance", "re"], ["cold resistance", "ld"], ["lightning resistance", "ng"], ["chaos resistance", "os"],
]);
const attributes = new Map([["strength", "str"], ["dexterity", "dex"], ["intelligence", "int"]]);
const patterns = new Map([
  ["quality", "y: \\+"], ["sockets", "ts: s"], ["rare", "y: r"], ["magic", "y: m"], ["normal", "y: n"],
  ["maximum life", "\\d.+m life"], ["maximum mana", "\\d.+m mana"],
  ["movement speed", "\\d+% i.+mov"], ["attack speed", "ck spe"], ["cast speed", "st spe"],
  ["maximum energy shield", "m energy sh"], ["armour", "(to|ed) armour"], ["evasion rating", "sion rat"],
  ["all elemental resistances", "all ele.+res"], ["all attributes", "all attr"],
  ["rarity of items", "d rari"], ["spirit", "to spir"], ["level of all", "^\\+.*ills$"],
  ["physical damage", "ysical damage($| to)"], ["spell damage", "ell.*ge$"],
  ["critical hit chance", "it chan"], ["critical damage bonus", "al damage bon"],
  ["accuracy rating", "acy rat"], ["elemental damage", "tal damage|\\d (fire|cold|lightning) da"],
]);

export function modifierTerms(modifier: string) {
  return modifier.toLowerCase().split(" / ").map(line => line
    .replace(/^adds [\d.#]+ to [\d.#]+ /, "added ")
    .replace(/^[\d.#]+% increased (physical|fire|cold|lightning|chaos|elemental) damage$/, "increased $1 damage")
    .replace(/^[+-]?[\d.#]+%? (?:to |increased )?/, "")
    .replace(/^rarity of items found$/, "rarity of items"));
}

function alternative(parts: string[]) {
  return parts.length === 1 ? parts[0] : "(" + parts.join("|") + ")";
}

function termPattern(term: string) {
  const pattern = patterns.get(term);
  if (pattern) return pattern;
  const added = term.match(/^added (physical|fire|cold|lightning|chaos) damage(.*)$/);
  if (added) return "\\d " + added[1] + " da" + (added[2] ? ".+" + literal(added[2]) : "");
  const increased = term.match(/^increased (physical|fire|cold|lightning|chaos|elemental) damage$/);
  if (increased) return "ed " + increased[1] + " da";
  const skill = term.match(/^level of all (.+) skills$/);
  if (skill) return "^\\+.*all " + literal(skill[1]) + " sk";
  return literal(term);
}

export function literal(term: string) {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function vendorRegex(terms: string[], all: boolean) {
  const unique = [...new Set(terms.filter(Boolean))];
  const parts: string[] = [];
  const bases = unique.flatMap(term => classes.get(term) ?? []);
  if (bases.length) parts.push("s: " + alternative(bases));
  const speeds = rolls.filter(roll => unique.includes(roll)).map(roll => roll.split("%")[0]);
  if (speeds.length && !unique.includes("movement speed")) parts.push(alternative(speeds) + "% i.+mov");
  for (const [family, format] of [
    [resistances, (values: string[]) => alternative(values) + " res"],
    [attributes, (values: string[]) => "o " + alternative(["all a", ...values])],
  ] as const) {
    const values = [...family].filter(([term]) => unique.includes(term)).map(([, value]) => value);
    if (all) parts.push(...values.map(value => format([value])));
    else if (values.length) parts.push(format(values));
  }
  for (const term of unique) {
    if (!classes.has(term) && !rolls.includes(term) && !resistances.has(term) && !attributes.has(term)) parts.push(termPattern(term));
  }
  return parts.length ? '"' + parts.join(all ? '" "' : "|") + '"' : "";
}

export function initialModifiers(modifiers: string[]) {
  const distinct = new Map<string, string>();
  for (const modifier of modifiers) {
    const pattern = vendorRegex(modifierTerms(modifier), false);
    if (!distinct.has(pattern)) distinct.set(pattern, modifier);
    if (distinct.size === 3) break;
  }
  return [...distinct.values()];
}

export function toggleTerms(selected: string[], terms: string[]) {
  return terms.every(term => selected.includes(term))
    ? selected.filter(term => !terms.includes(term))
    : [...new Set([...selected, ...terms])];
}

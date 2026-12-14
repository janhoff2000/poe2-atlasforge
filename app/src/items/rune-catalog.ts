import type { ItemPreview } from "@/engine";

export type Rune = ItemPreview["rune_choices"][number];
export const EMPTY_RUNE = "None";

const categories = new Map([
  ["Rune", "Runes"], ["SoulCore", "Soul Cores"], ["Idol", "Idols"],
  ["AbyssalEye", "Abyssal Eyes"], ["CongealedMist", "Congealed Mist"],
]);

type Match = (text: string) => boolean;

function searchTerm(token: string): Match {
  const exclude = token.startsWith("!");
  const term = exclude ? token.slice(1) : token;
  const quoted = term.startsWith('"');
  const delimited = term.length > 1 && term.startsWith("/") && term.endsWith("/");
  if (delimited || (!quoted && /[\\^$]|\[|\.[*+]/.test(term))) {
    const pattern = new RegExp(delimited ? term.slice(1, -1) : term, "im");
    return text => pattern.test(text) !== exclude;
  }
  const literal = (quoted ? term.slice(1).replace(/"$/, "") : term).toLowerCase();
  return text => text.includes(literal) !== exclude;
}

function socketSearch(query: string) {
  const clauses: Match[][] = [];
  let alternatives = false;
  for (const [token] of query.matchAll(/!?"[^"]*"?|!?\/(?:\\.|[^/\\])+\/|\||[^\s|]+/g)) {
    if (token === "|") {
      alternatives = true;
      continue;
    }
    if (token === "!") continue;
    if (!alternatives || !clauses.length) clauses.push([]);
    clauses[clauses.length - 1].push(searchTerm(token));
    alternatives = false;
  }
  return (text: string) => clauses.every(group => group.some(matches => matches(text)));
}

export function runeGroups(choices: Rune[], query: string, ranking: string[] | null) {
  let matches: Match;
  try {
    matches = socketSearch(query);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  const ranks = new Map(ranking?.map((name, i) => [name, i]));
  const groups = new Map<string, Rune[]>(Array.from(categories.values(), label => [label, []]));
  for (const choice of choices) {
    if (choice.name === EMPTY_RUNE) continue;
    const label = categories.get(choice.category) ?? choice.category;
    const text = [label, choice.name, ...choice.lines].join("\n").toLowerCase();
    if (!matches(text)) continue;
    const group = groups.get(label) ?? [];
    group.push(choice);
    groups.set(label, group);
  }
  for (const [label, group] of groups) {
    if (!group.length) groups.delete(label);
    group.sort((a, b) => (ranks.get(a.name) ?? ranks.size) - (ranks.get(b.name) ?? ranks.size)
      || a.name.localeCompare(b.name, "en"));
  }
  return [...groups];
}

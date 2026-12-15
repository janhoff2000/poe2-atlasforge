import type { SearchResult } from "./engine";

type Plan = SearchResult["plans"][number];

export function planDifferences(first: Plan, other: Plan) {
  const key = (node: Plan["nodes"][number]) => JSON.stringify([node.id, node.weapon_set, node.name, node.stats]);
  const changedNodes = (a: Plan["nodes"], b: Plan["nodes"]) => {
    const left = new Set(a.map(key));
    const right = new Set(b.map(key));
    return [...new Set([...a, ...b].filter(n => left.has(key(n)) !== right.has(key(n))).map(n => n.id))];
  };
  const passives = new Set([...changedNodes(first.nodes, other.nodes), ...changedNodes(first.refunded, other.refunded)]);
  const added = other.gems.filter(g => !first.gems.some(f => f.id === g.id));
  const omitted = first.gems.filter(g => !other.gems.some(f => f.id === g.id));
  const differences: string[] = [];
  if (passives.size) {
    const changed = [...other.nodes, ...other.refunded, ...first.nodes, ...first.refunded];
    const names = [...new Set(changed.filter(n => passives.has(n.id)).map(n => n.name))];
    const detail = names.length <= 2 ? ` (${names.join(", ")})` : "";
    differences.push(`${passives.size} ${passives.size === 1 ? "passive differs" : "passives differ"}${detail}`);
  }
  if (added.length) differences.push(`Uses ${added.map(g => g.name).join(", ")}`);
  if (omitted.length) differences.push(`Skips ${omitted.map(g => g.name).join(", ")}`);
  for (const gem of first.removed) {
    if (!other.removed.some(g => g.index === gem.index) && !other.enabled.some(g => g.index === gem.index)) differences.push(`Keeps ${gem.name}`);
  }
  for (const gem of other.removed) {
    if (!first.removed.some(g => g.index === gem.index)) differences.push(`Removes ${gem.name}`);
  }
  for (const gem of other.enabled) {
    if (!first.enabled.some(g => g.index === gem.index)) differences.push(`Enables ${gem.name}`);
  }
  return differences;
}

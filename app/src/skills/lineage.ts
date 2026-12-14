import type { Gem, GemInfo, SocketGroup } from "@/engine";

export type LineageLocation = { group: number; slot: number; name: string };
export type LineageIndex = Map<string, LineageLocation[]>;

type Group = Pick<SocketGroup, "label" | "display_label"> & {
  gems: Pick<Gem, "gem_id" | "name" | "support">[];
};

export function indexLineage(catalog: Pick<GemInfo, "id" | "lineage">[], groups: Group[]): LineageIndex {
  const index: LineageIndex = new Map();
  for (const gem of catalog) {
    if (gem.lineage) index.set(gem.id, []);
  }
  groups.forEach(({ gems, label, display_label }, group) => {
    const name = label || gems.find((gem) => !gem.support)?.name || display_label || `Group ${group + 1}`;
    gems.forEach(({ gem_id }, slot) => {
      if (gem_id) index.get(gem_id)?.push({ group, slot, name });
    });
  });
  return index;
}

export function lineageWarning(locations: LineageLocation[] | undefined, group: number | null, slot?: number) {
  const other = locations?.find((entry) => entry.group !== group || entry.slot !== slot);
  if (!other) return;
  return other.group === group ? "Already socketed in this group" : `Already socketed in ${other.name}`;
}

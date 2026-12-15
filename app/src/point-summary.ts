import type { PassivePoints } from "@/engine";

export function extendBlocker(points: PassivePoints, allocation: number) {
  const { passives, level_limit: limit, active_weapon_set: active } = points;
  const set = allocation === 1 ? points.weapon_sets[active - 1] : undefined;
  if (points.imported_quest_minimum != null) {
    return "Extend needs unspent passive points. Open Configure points to confirm the quest rewards missing from your import.";
  }
  if (passives.used > limit) {
    return `Your tree uses ${passives.used} passive points, above the configured limit of ${limit}. Check Configure points before extending it.`;
  }
  if (!limit) {
    return "Extend needs at least one passive point. Check your character level and quest rewards in Configure points.";
  }
  if (set && points.available > 0) {
    return `Weapon set ${active} uses ${set.used} of ${points.set_limit} weapon-set points. Choose Shared to spend your remaining passive points on both sets.`;
  }
  const spent = limit === 1 ? "your only passive point" : `all ${limit} passive points`;
  return `You’ve spent ${spent}. Extend needs at least one unspent point. Choose Refine to move existing points or Supports to change gems only.`;
}

export function pointSummary(points: PassivePoints) {
  const minimum = points.imported_quest_minimum;
  const incomplete = minimum != null;
  const available = (count: number | undefined) => {
    if (count == null) return "—";
    if (!incomplete) return String(count);
    return count ? `At least ${count}` : "Unknown";
  };
  return {
    incomplete,
    source: incomplete ? "Imported tree" : points.manual_budget ? "Manual" : "Level and quests",
    spent: incomplete ? String(points.passives.used) : `${points.passives.used} of ${points.level_limit}`,
    questPoints: incomplete ? available(minimum) : String(points.quest_points),
    setLimit: incomplete ? available(points.set_limit) : String(points.set_limit),
    available,
    explanation: incomplete
      ? `The import didn’t list passive point rewards. ${minimum ? `The tree needed at least ${minimum} quest points. ` : ""}${points.suggested_campaign ? `Suggested preset: ${points.suggested_campaign}.` : "Check your rewards in Configuration."}`
      : null,
  };
}

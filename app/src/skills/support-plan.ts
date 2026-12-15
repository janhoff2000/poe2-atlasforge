import type { Gem } from "@/engine";

export const maxSupportSlots = 5;

export function supportPlan(gems: Pick<Gem, "support" | "fixed">[], rebuild: boolean, keep: number[], slots?: number) {
  const equipped = gems.filter(g => g.support).length;
  const replace = rebuild && equipped > 0;
  const locked = gems.flatMap((gem, index) =>
    replace && gem.support && !gem.fixed && keep.includes(index) ? [index] : []);
  const kept = replace ? locked.length + gems.filter(g => g.support && g.fixed).length : equipped;
  const minimum = Math.max(1, equipped);
  const total = Math.min(maxSupportSlots, Math.max(minimum, slots ?? equipped + 2));
  const suggestions = Math.max(0, total - kept);
  const problem = suggestions ? "" : replace
    ? "Every slot is reserved. Uncheck a support to let the optimizer change it."
    : "All slots are filled. Choose Rebuild to try different supports.";
  return { equipped, replace, locked, kept, minimum, total, suggestions, problem };
}

import { expect, test } from "bun:test";
import { planDifferences } from "../src/plan-differences";

const node = { id: 1, stats: ["+10 Strength"], name: "Strength", weapon_set: 1 };
const gem = { id: "gem", name: "Brutality II" };
const first = { nodes: [node], refunded: [], gems: [gem], removed: [], enabled: [], values: [100], point_cost: 1, score: 1 };

test("alternatives distinguish kept supports from removed supports", () => {
  const current = { name: "Burgeon I", index: 2 };
  const swap = { ...first, removed: [current] };
  expect(planDifferences(first, swap)).toEqual(["Removes Burgeon I"]);
  expect(planDifferences(swap, first)).toEqual(["Keeps Burgeon I"]);
  expect(planDifferences(swap, swap)).toEqual([]);
});

test("compares actual passives and supports even when totals are identical", () => {
  const next = { ...first, nodes: [{ ...node, id: 2, name: "Dexterity" }], gems: [{ id: "second", name: "Burgeon I" }] };
  expect(planDifferences(first, next)).toEqual([
    "2 passives differ (Dexterity, Strength)", "Uses Burgeon I", "Skips Brutality II",
  ]);
});

test("a weapon set change counts once and shared refunds do not count", () => {
  const refund = { ...node, id: 3 };
  expect(planDifferences({ ...first, refunded: [refund] }, {
    ...first, refunded: [refund], nodes: [{ ...node, weapon_set: 2 }],
  })).toEqual(["1 passive differs (Strength)"]);
});

test("different order alone is not a new gem or passive", () => {
  const plan = { ...first, nodes: [node, { ...node, id: 2 }], gems: [gem, { ...gem, id: "other" }] };
  expect(planDifferences(plan, { ...plan, nodes: plan.nodes.toReversed(), gems: plan.gems.toReversed() })).toEqual([]);
});

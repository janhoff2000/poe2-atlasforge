import { expect, test } from "bun:test";
import { supportPlan } from "../src/skills/support-plan";

const skill = { support: false, fixed: false };
const support = { support: true, fixed: false };
const group = [skill, support, support];

test("the total includes kept gems in both strategies", () => {
  expect(supportPlan(group, false, [1], 3)).toMatchObject({ suggestions: 1, locked: [], kept: 2 });
  expect(supportPlan(group, true, [], 3)).toMatchObject({ suggestions: 3, kept: 0 });
  expect(supportPlan(group, true, [2], 3)).toMatchObject({ suggestions: 2, locked: [2], kept: 1 });
});

test("a full skill can be rebuilt but cannot take additional gems", () => {
  const full = [skill, ...Array(5).fill(support)];
  expect(supportPlan(full, false, []).problem).toContain("Rebuild");
  expect(supportPlan(full, true, [])).toMatchObject({ suggestions: 5, problem: "" });
  expect(supportPlan(group, true, [1, 2], 2).problem).toContain("Uncheck");
});

test("fixed supports use a slot without sending a lock for a generated gem", () => {
  const gems = [{ ...support, fixed: true }, skill, support];
  expect(supportPlan(gems, true, [0, 1, 2, 9], 4)).toMatchObject({ locked: [2], kept: 2, suggestions: 2 });
  expect(supportPlan([skill], true, [1], 2)).toMatchObject({ replace: false, locked: [], suggestions: 2 });
});

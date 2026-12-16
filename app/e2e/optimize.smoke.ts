import { expect, test } from "@playwright/test";
import type { BuildLibrary, CalcResult, TreeLayout, Skills, Items } from "../src/engine";

const name = "Smoke Ranger";
const path = "/synthetic/ranger.xml";
const character = { level: 12, class_name: "Ranger", ascendancy: null };
const history = { can_undo: false, can_redo: false };
const version = "1_0";
const unused = { used: 0, max: 0, color: null };

const replies = {
  check_update: null,
  build_libraries: [{
    source: "Atlasforge", dir: "/synthetic", error: null,
    builds: [{ name, path, ...character, folder: "", modified: null }],
  }] satisfies BuildLibrary[],
  open_saved_build: {
    build_name: name, elapsed_ms: 1, notes: [], variants: [],
    stats: {
      character: { ...character, main_skill: null, main_skill_disabled: null },
      output: { Life: 320 },
      display: [{ key: "Life", label: "Life", value: 320, details: [], fmt: null, scale: null, group: 1, color: null }],
    },
    allocation: {
      ...history, version, class_id: 2, ascendancy: null, nodes: [],
      points: {
        manual_budget: null, level_points: 11, quest_points: 0, imported_quest_minimum: null,
        suggested_campaign: null, automatic_level: false, passive_ceiling: 99, level_limit: 11,
        available: 8, set_available: 0, joint_available: 8, set_limit: 0, active_weapon_set: 1,
        passives: { used: 3, max: 11, color: null }, weapon_sets: [unused, unused],
        ascendancy: unused, required_level: 4, progress: null, extra_points: 0, warnings: [],
      },
    },
  } satisfies CalcResult,
  tree_layout: {
    version, nodes: [], connectors: [], sprites: {}, images: {}, classes: [], decorations: [],
  } satisfies TreeLayout,
  skills: {
    ...history, groups: [], main_group: null, weapon_icons: {}, recommended_support_tier: 1,
    support_tier_area_levels: [], spirit: { total: 0, reserved: 0, remaining: 0 },
  } satisfies Skills,
  items: {
    ...history, item_set: 1, item_sets: [], weapon_set: 1, weapon_sets: 2, slots: [], items: [],
  } satisfies Items,
};

test("Refine switches the passive budget to refunds", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(({ replies, path }) => {
    const unexpected: string[] = [];
    Object.assign(window, {
      unexpected,
      __TAURI_INTERNALS__: {
        async invoke(command: keyof typeof replies, args?: { path?: string }) {
          if (!Object.hasOwn(replies, command) || (command === "open_saved_build" && args?.path !== path)) {
            unexpected.push(command);
            throw new Error("Unexpected IPC: " + command);
          }
          return structuredClone(replies[command]);
        },
      },
    });
  }, { replies, path });

  await page.goto("/");
  await page.getByText(name, { exact: true }).click();
  await page.getByRole("navigation").getByRole("button", { name: "Optimize" }).click();
  const optimize = page.getByRole("main", { name: "Optimize" });
  const strategy = optimize.getByRole("radiogroup", { name: "Passive strategy" });
  const spend = optimize.getByRole("heading", { name: "Points to spend" });
  await expect(strategy.getByRole("radio", { name: "Extend" })).toBeChecked();
  await expect(spend).toBeVisible();

  const refine = strategy.getByRole("radio", { name: "Refine" });
  await refine.click();
  await expect(refine).toBeChecked();
  await expect(spend).toHaveCount(0);
  const refunds = optimize.getByRole("heading", { name: "Maximum refunds" });
  await expect(refunds).toBeVisible();
  await strategy.evaluate(element => element.scrollIntoView({ block: "start" }));
  await expect(refine).toBeInViewport();
  await expect(refunds).toBeInViewport();
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  const file = `optimize-${info.project.name}.png`;
  await page.screenshot({ path: info.outputPath(file), animations: "disabled" });
  await info.attach(file, { path: info.outputPath(file), contentType: "image/png" });
  expect(await page.evaluate(() => Reflect.get(window, "unexpected"))).toEqual([]);
  expect(errors).toEqual([]);
});

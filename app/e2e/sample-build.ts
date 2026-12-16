import type { Page } from "@playwright/test";
import type { BuildLibrary, CalcResult, TreeLayout, Skills, Items, TreeNode, NodePreview } from "../src/engine";

export const name = "Smoke Ranger";
const path = "/synthetic/ranger.xml";
const character = { level: 12, class_name: "Ranger", ascendancy: null };
const history = { can_undo: false, can_redo: false };
const version = "1_0";
const unused = { used: 0, max: 0, color: null };

// The fourth node is at the centre of the fitted canvas at either viewport.
const passiveId = 4;
const nodes: TreeNode[] = [-200, -100, 200, 0].map((x, i) => ({
  id: i + 1, x, y: x / 2, kind: "Normal", name: x === 0 ? "Fire Damage" : "Damage",
  stats: [], ascendancy: null, radius: 24, unlock: [], icon: "passive", icon_size: 24,
  frames: null, frame_size: 0, effect: null, effect_size: 0,
}));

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
      ...history, version, class_id: 2, ascendancy: null,
      nodes: nodes.filter(node => node.id !== passiveId).map(({ id }) => ({ id, weapon_set: 0, chosen: null })),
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
    version, nodes, connectors: [],
    sprites: { passive: { file: "passive.webp", u0: 0, v0: 0, u1: 1, v1: 1, w: 88, h: 88 } },
    images: {}, classes: [], decorations: [],
  } satisfies TreeLayout,
  skills: {
    ...history, groups: [], main_group: null, weapon_icons: {}, recommended_support_tier: 1,
    support_tier_area_levels: [], spirit: { total: 0, reserved: 0, remaining: 0 },
  } satisfies Skills,
  items: {
    ...history, item_set: 1, item_sets: [], weapon_set: 1, weapon_sets: 2, slots: [], items: [],
  } satisfies Items,
};

const preview: NodePreview = {
  action: "add", points: 1, highlight: [passiveId],
  tooltip: {
    header: "PASSIVE", lines: [], skills: [],
    title: { kind: "text", size: 16, font: "VAR", center: true, striped: false,
      indented: false, runs: [{ text: "Fire Damage", color: "#ffffff" }] },
  },
};

export async function openSampleBuild(page: Page) {
  await page.addInitScript(({ replies, path, passiveId, preview }) => {
    const unexpected: string[] = [];
    let allocated = false;
    Object.assign(window, {
      unexpected,
      __TAURI_INTERNALS__: {
        async invoke(command: string, args?: { path?: string; id?: number; action?: string }) {
          if (command === "node_preview" && args?.id === passiveId) {
            return allocated ? { ...preview, action: "remove", points: 0 } : preview;
          }
          if (command === "toggle_node" && args?.id === passiveId && !allocated) {
            allocated = true;
            const result = structuredClone(replies.open_saved_build);
            const { allocation } = result;
            allocation.nodes.push({ id: passiveId, weapon_set: 0, chosen: null });
            allocation.can_undo = true;
            allocation.points.passives.used = 4;
            allocation.points.available = 7;
            allocation.points.joint_available = 7;
            return { result, choices: [], message: null };
          }
          if (command === "edit_tree" && args?.action === "undo" && allocated) {
            allocated = false;
            const result = structuredClone(replies.open_saved_build);
            result.allocation.can_redo = true;
            return result;
          }
          if (Object.hasOwn(replies, command) && (command !== "open_saved_build" || args?.path === path)) {
            return structuredClone(replies[command as keyof typeof replies]);
          }
          unexpected.push(command);
          throw new Error("Unexpected IPC: " + command);
        },
      },
    });
  }, { replies, path, passiveId, preview });
  await page.goto("/");
  await page.getByText(name, { exact: true }).click();
}

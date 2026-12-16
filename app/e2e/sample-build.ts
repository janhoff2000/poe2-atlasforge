import type { CalcResult, Items, ItemTooltip, NodePreview, Skills, TradePreset } from "../src/engine";
import code from "./duelist.pob?raw";

// Rust imports the pinned export and records the three tree states before Vite starts.
// Each page replays them independently, including during parallel Playwright runs.
interface Fixture {
  build: CalcResult;
  allocated: CalcResult;
  undone: CalcResult;
  skills: Skills;
  gem_options: import("../src/engine").GemOptions;
  catalog: import("../src/engine").GemInfo[];
  items: Items;
  deleted: Items;
  restored: Items;
  deleted_id: number;
  slot: string;
  tooltips: Record<string, ItemTooltip>;
  trade: Record<TradePreset, import("../src/bindings").TradeSearch_Serialize>;
  passive: number;
  preview: NodePreview;
  removal: NodePreview;
}

async function readFixture(file: string) {
  const response = await fetch("/review/" + file);
  if (!response.ok) throw new Error(`Could not load ${file}: ${response.status}`);
  return response.json();
}

const fixture: Promise<Fixture> = readFixture("data.json");
const unexpected: string[] = [];
let allocated = false;
const saved = [{ name: "Duelist 1.0", path: "Duelist 1.0.xml" }];
let current = saved[0];

function snapshot(data: CalcResult) {
  return { ...data, build_name: current.name, build_path: current.path };
}

async function invoke(command: string, args?: { channel?: { onmessage: (value: unknown) => void }; approved?: boolean; edit?: import("../src/engine").ItemEdit; name?: string; code?: string; path?: string; id?: number; action?: string; other?: boolean; preset?: TradePreset; slot?: string; url?: string; item?: { slot?: string; id?: number } }) {
  const data = await fixture;
  switch (command) {
    case "watch_saves":
      Object.assign(window, { requestSave: args?.channel?.onmessage });
      return null;
    case "answer_save": {
      Object.assign(window, { saveAnswer: [args?.id, args?.approved] });
      if (!args?.approved) return null;
      if (args.id === 3) return current.path;
      if (args.id === 4) return saved[0].path;
      const name = args.id === 5 ? "AI - Duelist (2)" : "AI - Duelist";
      saved.push({ name, path: name + ".xml" });
      return name + ".xml";
    }
    case "check_update": return null;
    case "mcp_executable": return String.raw`C:\Users\O'Neil\PoE2 Atlasforge\atlasforge-mcp.exe`;
    case "build_libraries":
      return [{ source: "Atlasforge", dir: "", error: null, builds: saved.map(build => ({
        ...data.build.stats.character, ...build, folder: "", modified: null,
      })) }];
    case "load_build":
    case "open_saved_build": {
      if (command === "load_build") {
        if (args?.code !== code.trim()) break;
        current = { name: data.build.build_name, path: data.build.build_name + ".xml" };
        saved.push(current);
      } else {
        const build = saved.find(entry => entry.path === args?.path);
        if (!build) break;
        current = build;
        Object.assign(window, { openedPath: build.path });
      }
      allocated = false;
      return snapshot(data.build);
    }
    case "rename_build": {
      const build = saved.find(entry => entry.path === args?.path);
      if (!build || !args?.name) break;
      if (saved.some(entry => entry.name === args.name)) throw new Error("A build with that name already exists in this folder.");
      build.name = args.name;
      build.path = args.name + ".xml";
      return build === current ? build.path : null;
    }
    case "tree_layout": return readFixture("layout.json");
    case "skills": return data.skills;
    case "gem_options": return data.gem_options;
    case "gem_list": return data.catalog;
    case "items": return data.items;
    case "edit_items":
      if (args?.edit?.kind === "delete" && args.edit.item === data.deleted_id)
        return { items: data.deleted, result: null, added: null, message: null };
      if (args?.edit?.kind === "undo")
        return { items: data.restored, result: null, added: null, message: null };
      break;
    case "item_tooltip":
      if (args?.item?.slot && data.tooltips[args.item.slot]) return data.tooltips[args.item.slot];
      if (args?.item?.id === data.deleted_id) return data.tooltips[data.slot];
      break;
    case "trade_search":
      if (args?.other === false && args.slot === data.slot && args.preset) return data.trade[args.preset];
      break;
    case "open_trade_search":
      if (!args || !Object.values(data.trade).some(search => search.url === args.url)) break;
      Object.assign(window, { openedTrade: args.url });
      return null;
    case "node_preview":
      if (args?.id === data.passive) return allocated ? data.removal : data.preview;
      throw new Error("Only the sample Attack Speed node has a recorded preview.");
    case "toggle_node":
      if (args?.id !== data.passive || allocated) break;
      allocated = true;
      return { result: snapshot(data.allocated), choices: [], message: null };
    case "edit_tree":
      if (args?.action !== "undo" || !allocated) break;
      allocated = false;
      return snapshot(data.undone);
  }
  unexpected.push(command);
  throw new Error("Unexpected IPC: " + command);
}

Object.assign(window, { unexpected, __TAURI_INTERNALS__: { invoke, transformCallback: () => 1 } });

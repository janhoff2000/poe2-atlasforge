import type { CalcResult, Items, NodePreview, Skills } from "../src/engine";
import code from "./duelist.pob?raw";

// Rust imports the pinned export and records the three tree states before Vite starts.
// Each page replays them independently, including during parallel Playwright runs.
interface Fixture {
  build: CalcResult;
  allocated: CalcResult;
  undone: CalcResult;
  skills: Skills;
  items: Items;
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
const path = "duelist.pob";

async function invoke(command: string, args?: { code?: string; path?: string; id?: number; action?: string }) {
  const data = await fixture;
  switch (command) {
    case "check_update": return null;
    case "mcp_executable": return String.raw`C:\Users\O'Neil\PoE2 Atlasforge\atlasforge-mcp.exe`;
    case "build_libraries":
      return [{ source: "Atlasforge", dir: "", error: null, builds: [{
        ...data.build.stats.character, name: "Duelist 1.0", folder: "", path, modified: null,
      }] }];
    case "load_build":
    case "open_saved_build":
      if (command === "load_build" ? args?.code !== code.trim() : args?.path !== path) break;
      allocated = false;
      return data.build;
    case "tree_layout": return readFixture("layout.json");
    case "skills": return data.skills;
    case "items": return data.items;
    case "node_preview":
      if (args?.id === data.passive) return allocated ? data.removal : data.preview;
      throw new Error("Only the sample Attack Speed node has a recorded preview.");
    case "toggle_node":
      if (args?.id !== data.passive || allocated) break;
      allocated = true;
      return { result: data.allocated, choices: [], message: null };
    case "edit_tree":
      if (args?.action !== "undo" || !allocated) break;
      allocated = false;
      return data.undone;
  }
  unexpected.push(command);
  throw new Error("Unexpected IPC: " + command);
}

Object.assign(window, { unexpected, __TAURI_INTERNALS__: { invoke } });

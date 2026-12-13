// Downloads the support gems' round icons, which PoB does not ship, from RePoE's export of the
// game data: https://repoe-fork.github.io/poe2/. Run it after a game patch, once RePoE has
// caught up: `bun run fetch-gem-art`.

import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";

const REPOE = "https://repoe-fork.github.io/poe2";
const app = join(import.meta.dir, "..");
const pobGems = join(app, "..", "engine", "pob2", "src", "Data", "Gems.lua");
const artDir = join(app, "public", "gem-art", "support");
const mapFile = join(app, "src", "skills", "support-icons.json");

type RepoeGem = { gem_type: string; icon_dds_file: string | null; base_item: { id: string } | null };
type RepoeBaseItem = { visual_identity?: { dds_file?: string } };

async function repoe<T>(file: string): Promise<T> {
  const response = await fetch(`${REPOE}/${file}`);
  if (!response.ok) throw new Error(`RePoE ${file}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

const pobGameIds = new Set([...(await Bun.file(pobGems).text()).matchAll(/gameId = "([^"]+)"/g)].map((m) => m[1]));
const gems = Object.values(await repoe<Record<string, RepoeGem>>("skill_gems.json"));
const baseItems = await repoe<Record<string, RepoeBaseItem>>("base_items.json");

// Lineage supports have no round icon in the game data (RePoE gives "4k/"), so they get the
// picture of their gem instead.
function artFor(gem: RepoeGem, gameId: string): string | undefined {
  if (gem.icon_dds_file?.endsWith(".dds")) return gem.icon_dds_file;
  const item = baseItems[gameId]?.visual_identity?.dds_file;
  return item?.endsWith(".dds") ? item : undefined;
}

const iconByGameId: Record<string, string> = {};
const fileByIcon = new Map<string, string>();
for (const gem of gems) {
  const gameId = gem.base_item?.id;
  if (gem.gem_type !== "support" || !gameId || !pobGameIds.has(gameId)) continue;
  const art = artFor(gem, gameId);
  if (!art) continue;
  let file = fileByIcon.get(art);
  if (!file) {
    const name = art.split("/").pop()!.replace(/\.dds$/i, "");
    const taken = new Set(fileByIcon.values());
    file = `${name}.webp`;
    for (let n = 2; taken.has(file); n++) file = `${name}-${n}.webp`;
    fileByIcon.set(art, file);
  }
  iconByGameId[gameId] = file;
}

await mkdir(artDir, { recursive: true });
const existing = new Set((await readdir(artDir)).filter((f) => f.endsWith(".webp")));
let downloaded = 0;
const failed = new Map<string, string>();
const queue = [...fileByIcon].filter(([, file]) => !existing.has(file));
await Promise.all(
  Array.from({ length: 8 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [dds, file] = next;
      const image = await fetch(`${REPOE}/${dds.replace(/\.dds$/i, ".webp")}`);
      if (!image.ok) {
        failed.set(file, `${dds} (HTTP ${image.status})`);
        continue;
      }
      await Bun.write(join(artDir, file), await image.arrayBuffer());
      downloaded++;
    }
  }),
);
for (const [gameId, file] of Object.entries(iconByGameId)) if (failed.has(file)) delete iconByGameId[gameId];

const wanted = new Set(Object.values(iconByGameId));
const stale = [...existing].filter((f) => !wanted.has(f));
await Promise.all(stale.map((f) => rm(join(artDir, f))));

const sorted = Object.fromEntries(Object.entries(iconByGameId).sort(([a], [b]) => a.localeCompare(b)));
await Bun.write(mapFile, JSON.stringify(sorted, null, 2) + "\n");

const pobSupports = (await Bun.file(pobGems).text()).split(/\n\t\["/).filter((entry) => /gemType = "Support"/.test(entry));
const missing = pobSupports
  .map((entry) => entry.match(/gameId = "([^"]+)"/)?.[1])
  .filter((id): id is string => !!id && !iconByGameId[id]);

console.log(`${Object.keys(iconByGameId).length} support gems, ${wanted.size} icons`);
console.log(`downloaded ${downloaded}, removed ${stale.length}, kept ${existing.size - stale.length}`);
if (failed.size) console.log(`failed:\n  ${[...failed.values()].join("\n  ")}`);
if (missing.length) console.log(`PoB supports without an icon in RePoE:\n  ${missing.join("\n  ")}`);

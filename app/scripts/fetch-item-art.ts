import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";

const source = "https://repoe-fork.github.io/poe2/";
const app = join(import.meta.dir, "..");
const data = join(app, "../engine/pob2/src/Data");
const output = join(app, "public/item-art");
type Entry = { name: string; visual_identity?: { dds_file?: string }; is_alternate_art?: boolean };

async function catalog(file: string) {
  const response = await fetch(source + file);
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return (await response.json()) as Record<string, Entry>;
}

async function definitions(folder: string) {
  const dir = join(data, folder);
  const files = (await readdir(dir, { recursive: true })).filter(file => file.endsWith(".lua")).sort();
  return (await Promise.all(files.map(file => Bun.file(join(dir, file)).text()))).join("\n");
}

const [bases, uniques, baseLua, runeLua] = await Promise.all([
  catalog("base_items.json"), catalog("uniques.json"), definitions("Bases"),
  Bun.file(join(data, "ModRunes.lua")).text(),
]);
const paths = new Map<string, string>();
function register(map: Map<string, string>, name: string, entry?: Entry) {
  const dds = entry?.visual_identity?.dds_file;
  if (!dds?.endsWith(".dds") || map.has(name)) return;
  const path = dds.slice(0, -4) + ".webp";
  const file = Bun.SHA256.hash(path, "hex").slice(0, 20) + ".webp";
  paths.set(path, file);
  map.set(name, file);
}

const base = new Map<string, string>();
const unique = new Map<string, string>();
const rune = new Map<string, string>();
function runeKey(name: string) {
  return name.normalize("NFD").replace(/\p{M}/gu, "");
}
const runeNames = new Map(Array.from(runeLua.matchAll(/^\t\["([^"]+)"\] = \{/gm), ([, name]) => [runeKey(name), name]));
for (const item of Object.values(bases)) {
  const name = item.name && runeNames.get(runeKey(item.name));
  if (name) register(rune, name, item);
}
for (const [, id, name] of baseLua.matchAll(/^itemBases\["([^"]+)"\] = \{\s*name = "([^"]+)"/gm)) {
  register(base, name, bases[id]);
}
for (const item of Object.values(uniques)) {
  if (!item.is_alternate_art && item.name) register(unique, item.name, item);
}
if (!base.size || !unique.size || !rune.size) throw new Error("Could not match PoB items to RePoE");

await mkdir(output, { recursive: true });
const queue = [...paths];
const missing = new Set<string>();
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [path, file] = next;
    const target = join(output, file);
    if (await Bun.file(target).exists() && !Bun.argv.includes("--refresh")) continue;
    const response = await fetch(source + path);
    if (response.status === 404) {
      missing.add(file);
      console.warn("Missing image", path);
      continue;
    }
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP" || bytes.readUInt32LE(4) + 8 !== bytes.length) {
      throw new Error(`Invalid WebP: ${path}`);
    }
    await Bun.write(target, bytes);
  }
}));

function index(entries: Map<string, string>) {
  return Object.fromEntries([...entries].filter(([, file]) => !missing.has(file)).sort(([a], [b]) => a.localeCompare(b, "en")));
}
const manifest = { base: index(base), unique: index(unique), rune: index(rune) };
console.log(`${Object.keys(manifest.rune).length} of ${runeNames.size} socketables`);
await Bun.write(join(app, "src/items/item-art.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`${Object.keys(manifest.base).length} bases, ${Object.keys(manifest.unique).length} uniques, ${paths.size - missing.size} images`);

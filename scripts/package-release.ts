import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import config from "../app/src-tauri/tauri.conf.json";
import pkg from "../app/package.json";
import { setupName } from "./setup-name";

const { version } = config;
const root = resolve(import.meta.dir, "..");
const app = join(root, "app");
const release = join(root, "target/release");
const output = join(root, Bun.argv.includes("--preview") ? "target/preview-releases" : "target/releases", version);
const installer = join(release, "bundle/nsis", config.productName + "_" + version + "_x64-setup.exe");
const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

function tauri(...args: string[]) {
  const result = Bun.spawnSync([process.execPath, "tauri", ...args], { cwd: app, stdout: "inherit", stderr: "inherit" });
  if (!result.success) throw new Error("Tauri failed: " + args[0]);
}

if (pkg.version !== version || Bun.TOML.parse(readFileSync(join(root, "Cargo.toml"), "utf8")).workspace.package.version !== version)
  throw new Error("Match the package, workspace and Tauri versions before packaging.");
if (process.env.GITHUB_REF_TYPE === "tag" && process.env.GITHUB_REF_NAME !== "v" + version)
  throw new Error("The release tag must match v" + version);

mkdirSync(output, { recursive: true });
const mcp = Bun.spawnSync(["cargo", "build", "--locked", "--release", "-p", "wraeforge-mcp"], {
  cwd: root, stdout: "inherit", stderr: "inherit",
});
if (!mcp.success) throw new Error("Could not build the Wraeforge MCP server.");
const sidecars = join(root, "target/sidecars");
mkdirSync(sidecars, { recursive: true });
// Keep the installed filename stable for existing assistant configurations.
copyFileSync(join(release, "wraeforge-mcp.exe"), join(sidecars, "atlasforge-mcp-x86_64-pc-windows-msvc.exe"));
const externalBin = ["../../target/sidecars/atlasforge-mcp"];
tauri("build", "--config", JSON.stringify({ bundle: { externalBin } }));
const setup = join(output, setupName(version));
copyFileSync(installer, setup);
const thin = join(output, "update.exe");
tauri("bundle", "--config", JSON.stringify({ bundle: {
  externalBin, resources: [], windows: { nsis: { installerHooks: "update.nsh" } }
} }));
copyFileSync(installer, thin);
copyFileSync(setup, installer);

const files = [];
const pack = Bun.file(join(output, "engine.pack")).writer();
let offset = 0;
for (const [source, destination] of Object.entries(config.bundle.resources)) {
  if (!destination.startsWith("pob2/")) continue;
  const from = resolve(app, "src-tauri", source);
  const paths = destination.endsWith(".md") ? [""] : readdirSync(from, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name).slice(from.length + 1)).sort();
  for (const relative of paths) {
    const data = readFileSync(join(from, relative));
    const encoded = Bun.zstdCompressSync(data);
    const path = join(destination.slice(5), relative).replaceAll("\\", "/");
    files.push({ path, hash: hash(data), offset, size: encoded.length, length: data.length });
    pack.write(encoded);
    offset += encoded.length;
  }
}
await pack.end();
if (Bun.file(join(output, "engine.pack")).size !== offset) throw new Error("Incomplete engine pack");
const binary = readFileSync(thin);
const manifest = JSON.stringify({ version, app_size: binary.length, app_hash: hash(binary), files });
const index = join(output, "engine.json");
writeFileSync(index, manifest);
console.log("Prepared", output);

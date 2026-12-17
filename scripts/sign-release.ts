import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import config from "../app/src-tauri/tauri.conf.json";
import { setupName } from "./setup-name";

const { version } = config;
const root = resolve(import.meta.dir, "..");
const output = join(root, "target/releases", version);
const feed = config.plugins.updater.endpoints[0].replace("latest/download/latest.json", "download/v" + version);
const key = process.env.TAURI_SIGNING_PRIVATE_KEY ? [] : [
  "--private-key-path", process.env.TAURI_SIGNING_PRIVATE_KEY_PATH || join(homedir(), ".tauri/atlasforge.key"),
];

function sign(name: string) {
  const path = join(output, name);
  const result = Bun.spawnSync([process.execPath, "tauri", "signer", "sign", ...key, "--app-version", version, path],
    { cwd: join(root, "app"), stderr: "inherit" });
  if (!result.success) throw new Error("Could not sign " + name);
  return readFileSync(path + ".sig", "utf8").trim();
}

const metadata = {
  installer: setupName(version),
  version,
  platforms: { "windows-x86_64": { url: feed + "/update.exe", signature: sign("update.exe") } },
  engine_signature: sign("engine.json"),
};
writeFileSync(join(output, "latest.json"), JSON.stringify(metadata, null, 2));

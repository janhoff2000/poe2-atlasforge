// Every check the project has, in one command: `bun scripts/verify.ts` from the repo root.
// Exits non-zero when anything fails.
//
// `--hook` is for Claude Code's Stop hook: it reads the hook's JSON on stdin, skips the checks
// whose files have not changed since they last passed, and exits 2 (which sends the output back
// to the agent) on failure. A failure is reported once; the same unchanged failure lets the agent
// stop, so it can say what it could not fix instead of looping.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const statePath = join(root, "target", "verify-state.json");
const hook = process.argv.includes("--hook");

type Group = "guards" | "rust" | "app";
type Check = { group: Group; name: string; run: () => Promise<string | null> };

const inGroup: Record<Group, (path: string) => boolean> = {
  guards: () => false,
  rust: (p) =>
    p === "Cargo.toml" || p === "Cargo.lock" || p.startsWith("crates/") || (p.startsWith("app/src-tauri/") && !p.startsWith("app/src-tauri/gen/")),
  app: (p) => p.startsWith("app/") && !p.startsWith("app/src-tauri/") && !p.startsWith("app/public/"),
};

async function exec(cmd: string[], cwd = root): Promise<{ ok: boolean; output: string }> {
  const proc = Bun.spawn(cmd, { cwd, stdout: "pipe", stderr: "pipe", env: process.env });
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  return { ok: (await proc.exited) === 0, output: (out + err).trim() };
}

const tail = (text: string, lines = 80) => text.split(/\r?\n/).slice(-lines).join("\n");

function command(group: Group, name: string, cmd: string[], cwd?: string): Check {
  return {
    group,
    name,
    run: async () => {
      const { ok, output } = await exec(cmd, cwd);
      return ok ? null : tail(output);
    },
  };
}

const checks: Check[] = [
  {
    group: "guards",
    name: "engine/pob2 is unmodified",
    run: async () => {
      const { output } = await exec(["git", "-C", "engine/pob2", "status", "--porcelain"]);
      return output
        ? `engine/pob2 is upstream Path of Building and must stay unmodified:\n${output}\n` +
            "Undo these changes (git -C engine/pob2 checkout -- . && git -C engine/pob2 clean -fd). " +
            "Reach PoB internals from crates/atlasforge-core/lua/api.lua instead; fixes to PoB itself go upstream as a pull request."
        : null;
    },
  },
  {
    group: "guards",
    name: "no npm lockfile",
    run: async () => {
      const { output } = await exec(["git", "ls-files", "-co", "--exclude-standard", "--", "*package-lock.json"]);
      return output ? `Delete ${output}: this project uses Bun (bun install, bun run <script>, bun x <tool>).` : null;
    },
  },
  {
    group: "guards",
    name: "no escape hatches",
    run: async () => {
      const { output } = await exec([
        "git", "grep", "--untracked", "-nE",
        String.raw`#!?\[(allow|expect)\(|@ts-(ignore|expect-error|nocheck)|(oxlint|eslint)-disable|as unknown as|luacheck:[[:space:]]*ignore`,
        "--", ".", ":!engine/**", ":!.claude/**", ":!*.md", ":!app/lint/**", ":!app/src/bindings.ts", ":!scripts/verify.ts",
      ]);
      return output
        ? `Suppressing a check hides a problem instead of fixing it:\n${output}\n` +
            "Fix the cause so the check passes. If the rule itself is wrong for this project, change it in its " +
            "config (.oxlintrc.json, Cargo.toml lints, tsconfig) for every file, not with a comment or attribute here."
        : null;
    },
  },
  {
    group: "rust",
    name: "strict deserialisation",
    run: async () => {
      const { output } = await exec(["git", "ls-files", "-co", "--exclude-standard", "--", "*.rs", ":!engine/**"]);
      const problems: string[] = [];
      for (const file of output.split("\n").filter(Boolean)) {
        const lines = readFileSync(join(root, file), "utf8").split(/\r?\n/);
        lines.forEach((line, i) => {
          if (/#\[derive\([^)]*\bDeserialize\b/.test(line)) {
            let j = i + 1;
            while (j < lines.length && /^\s*#\[/.test(lines[j]) && !lines[j].includes("deny_unknown_fields")) j++;
            if (!lines[j]?.includes("deny_unknown_fields")) {
              problems.push(`${file}:${i + 1}: Deserialize without #[serde(deny_unknown_fields)]`);
            }
          }
          if (/#\[serde\([^)]*\bdefault\b/.test(line) && !/:\s*Option</.test(lines[i + 1] ?? "")) {
            problems.push(`${file}:${i + 1}: #[serde(default)] on a field that is not an Option`);
          }
        });
      }
      return problems.length
        ? `Data read from Lua or the page must match its Rust type exactly, so a renamed or missing field fails ` +
            `loudly instead of turning into an empty value:\n${problems.join("\n")}\n` +
            "Add #[serde(deny_unknown_fields)] to the type. Instead of #[serde(default)], have lua/api.lua (or the page) " +
            "always send the field, or make it an Option, or group fields that only exist together in their own Option<struct>."
        : null;
    },
  },
  command("rust", "cargo clippy", ["cargo", "clippy", "--workspace", "--all-targets", "--release", "--", "-D", "warnings"]),
  command("rust", "cargo test", ["cargo", "test", "--workspace", "--release"]),
  command("app", "tsc", [process.execPath, "x", "tsc", "--noEmit", "-p", "."], join(root, "app")),
  command("app", "oxlint", [process.execPath, "run", "lint"], join(root, "app")),
];

type State = { passed: Partial<Record<Group, string>>; reportedFailure?: string };

function readState(): State {
  try {
    return JSON.parse(readFileSync(statePath, "utf8")) as State;
  } catch {
    return { passed: {} };
  }
}

async function fingerprints(): Promise<Record<Group, string>> {
  const { output } = await exec(["git", "ls-files", "-co", "--exclude-standard"]);
  const files = output.split(/\r?\n/).filter(Boolean).sort();
  const result = {} as Record<Group, string>;
  for (const group of Object.keys(inGroup) as Group[]) {
    const hash = createHash("sha1");
    for (const file of files.filter(inGroup[group])) {
      const path = join(root, file);
      if (!existsSync(path)) continue;
      const { mtimeMs, size } = statSync(path);
      hash.update(`${file}\0${mtimeMs}\0${size}\n`);
    }
    result[group] = hash.digest("hex");
  }
  return result;
}

const state = readState();
const prints = await fingerprints();
const due = checks.filter((check) => !hook || check.group === "guards" || state.passed[check.group] !== prints[check.group]);

const failures: { check: Check; report: string }[] = [];
for (const check of due) {
  if (!hook) console.log(`… ${check.name}`);
  const report = await check.run();
  if (report !== null) failures.push({ check, report });
}

const failedGroups = new Set(failures.map((f) => f.check.group));
for (const check of due) {
  if (!failedGroups.has(check.group)) state.passed[check.group] = prints[check.group];
}

if (failures.length === 0) {
  delete state.reportedFailure;
  writeFileSync(statePath, JSON.stringify(state));
  if (!hook) console.log(`verify passed (${due.map((c) => c.name).join(", ")})`);
  process.exit(0);
}

const message = failures.map(({ check, report }) => `✗ ${check.name}\n${report}`).join("\n\n");
const failure = createHash("sha1").update(JSON.stringify(prints) + message).digest("hex");
if (hook && state.reportedFailure === failure) {
  process.exit(0);
}
state.reportedFailure = hook ? failure : state.reportedFailure;
writeFileSync(statePath, JSON.stringify(state));
console.error(`verify failed. Fix the cause, not the check:\n\n${message}`);
process.exit(hook ? 2 : 1);

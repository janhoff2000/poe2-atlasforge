// Claude Code PreToolUse hook: refuses tool calls that break a project rule, saying what to do
// instead. Exit 2 blocks the call and sends the message to the agent.

type HookInput = { tool_name?: string; tool_input?: { file_path?: string; notebook_path?: string; command?: string } };

const input = JSON.parse(await Bun.stdin.text()) as HookInput;
const tool = input.tool_name ?? "";
const params = input.tool_input ?? {};

function refuse(message: string): never {
  console.error(message);
  process.exit(2);
}

const path = (params.file_path ?? params.notebook_path ?? "").replaceAll("\\", "/");
if (/(^|\/)engine\/pob2\//.test(path)) {
  refuse(
    "engine/pob2 is upstream Path of Building and is never edited. Reach PoB internals from " +
      "crates/atlasforge-core/lua/api.lua instead; fixes to PoB itself go upstream as a pull request.",
  );
}

const shellCommand = tool === "Bash" || tool === "PowerShell" ? (params.command ?? "") : "";
if (/(^|[;&|(]\s*|\$\(\s*|\n\s*)(npm|npx|pnpm|yarn)(\.cmd)?\s/.test(shellCommand)) {
  refuse("This project uses Bun only: bun install, bun run <script>, bun x <tool>. Never npm, npx, pnpm or yarn.");
}

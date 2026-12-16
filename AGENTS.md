# PoE2 Atlasforge — guide for AI coding sessions

Build planner for Path of Exile 2. Windows desktop app. Open source (MIT).

## Branches and releases

- Use `dev` for everyday development. Start feature and fix branches from the latest
  `dev` and target `dev` when opening pull requests.
- Keep `main` at the latest released version. Only when the user requests a release,
  merge `dev` into `main` and tag the resulting commit on `main` as `vX.Y.Z`.

## Architecture

- `engine/pob2` — Git submodule of PathOfBuilding-PoE2. **Never edited**: `scripts/guard.ts` refuses it and verify fails on it.
  It follows PoB's `master` branch (releases), not `dev`, so it matches the PoB players
  have installed. Upstream updates must stay a plain `git submodule update --remote`. If PoB itself
  needs a change, it goes upstream as a pull request.
- `crates/atlasforge-core` — Rust. Embeds LuaJIT via mlua and boots PoB headless.
  - `lua/boot.lua` replaces PoB's HeadlessWrapper; `lua/api.lua` is the *only* place
    that touches PoB internals (`build`, `calcsTab.mainOutput`, ...). When upstream
    refactors break something, fix it there.
  - `Engine` sets the process working directory to `engine/pob2/src` (PoB uses relative
    paths): one engine per process, absolute paths everywhere else.
  - `EngineHandle` runs the engine on its own thread; apps use that, never `Engine` directly.
- `app/` — Tauri 2 desktop app. `src-tauri/` is Rust (commands call `EngineHandle`),
  `src/` is React + TypeScript. `src/bindings.ts` is generated from the Rust commands and types
  (tauri-specta; the `bindings_are_current` test regenerates it), and `src/engine.ts` names them for the page.
- Planned: `crates/atlasforge-mcp` (MCP server on top of core), build optimizer.

## UI (app/src)

- Package manager and script runner is **Bun** (no Node.js): `bun install`, `bun run <script>`,
  `bun x <tool>` (the Windows install has no `bunx` shim).
- Tailwind CSS v4 + shadcn/ui, always dark (`<html class="dark">`). Add shadcn components with
  `bun x --bun shadcn@latest add <name>`; they land in `src/components/ui/` and may be edited there.
- Layout and text use [layout-kit](https://github.com/janhoff2000/layout-kit): `VStack`, `HStack`,
  `Stack`, `ZStack`, `Spacer`, `Grid`, `Text` from `@/components/ui/layout` and `@/components/ui/text`.
  No raw `div`/`p`/`span`/`h1`..., no layout classes (flex, gap, padding, margin, font sizes) in
  feature code; `className` is for visual classes only (colors, borders, radius, width/height).
  `bun run lint` (oxlint) enforces this. Update the kit with `bun x --bun shadcn@latest add @layout-kit/all --overwrite`.
- The passive tree will be its own WebGL canvas component; layout-kit does not apply inside it.

## Design

- Linear-style ("option A"): a quiet sidebar for navigation, the work in one raised panel, and
  the stat column always visible on the right. Colours and type follow
  `docs/design/references/linear-DESIGN.md` (near-black surface ladder, hairline borders, Inter,
  lavender `#5e6ad2` as the only interface accent). Method: `.Codex/skills/linear-design-principles`.
- Every other colour is a game colour from PoB (stat labels, item rarity) and carries meaning.
  Use `text-gain` / `text-loss` for better and worse values.
- Screens keep PoB's tab names and order (`docs/design/pob-layout.md`), and each one says in a
  sentence what it is for. No warm browns, cream, brass or serif display type: the user rejected
  that look as too much like Codex.

## Rules

- The engine computes every number. The UI and any AI features never do game math.
- Keep `atlasforge-core` free of UI code.
- Treat a single behavior change that requires edits in multiple places as a code smell
  (shotgun surgery). Before fixing a bug or changing shared UI, find every place that
  implements the same behavior. Put the shared decision in one function or component,
  make it the default for all callers, and verify each affected entry point. Keep
  intentionally independent behavior separate even when it looks similar.
- Fix the root cause. Never leave a workaround (a timer or retry hiding an ordering bug, a swallowed
  error, a special case around a bug elsewhere) or a comment defending one; a bug in PoB goes upstream.
  Verify refuses suppressed checks (`#[allow]`, `#[expect]`, `@ts-ignore`, lint-disable comments,
  `as unknown as`): a rule that is wrong for this project changes in its config, for every file.
- `bun scripts/verify.ts` runs every check: Clippy (warnings are errors), all Rust tests (`tests/reference/`
  holds builds saved by real PoB, and our numbers must match), tsc and oxlint. Codex runs it as the
  Stop hook (`.Codex/settings.json`), so a turn cannot end red; run it yourself after bigger changes.

## Commands

```powershell
bun scripts/verify.ts
cargo run -p atlasforge-core --release --example probe [-- build.xml]
cargo test -p atlasforge-core --release
cd app; bun install; bun tauri dev
```

## Cloud UI Review Workflow

Apply this workflow only to Atlasforge UI changes in Codex Cloud. Skip it in local sessions.
If you can’t confirm the session is running in Codex Cloud, skip this workflow and follow
the existing repository instructions.

1. Work on a branch based on `dev` and open or update a PR targeting `dev`. Leave the merge to the user.
2. Run the relevant Playwright smoke tests once when the UI is ready for review. Avoid rerunning
   them after every edit. Report what passed or failed and how long the suite took, excluding
   dependency setup.
3. Run the branch’s Vite preview on port 1420 with the test-only Tauri mock and sample data.
   Leave it running and share the private HTTP Preview in the Codex task so the user can test
   it on their iPhone. Don’t deploy it publicly.
4. Attach before and after screenshots directly to the PR using the same viewport and sample
   data. Keep review screenshots in ignored test output and never commit them. If GitHub
   attachments are unavailable, explain the blocker. Tell the user
   what to click and what still needs native Windows or real PoB testing. If you can’t provide
   a preview or screenshot, explain what blocked it.
5. When the user asks you to address PR feedback, update the same branch and refresh the
   preview and screenshots so the user can review the latest changes.

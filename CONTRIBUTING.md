# Contributing to Atlasforge

You can help by reproducing a bug, testing a fix, improving the docs, or sending a patch.
Search [existing issues](https://github.com/janhoff2000/poe2-atlasforge/issues) first.
For a larger change, describe the problem in a [feature request](https://github.com/janhoff2000/poe2-atlasforge/issues/new/choose)
so we can discuss the approach before you spend time implementing it.

## Report a problem

Include the Atlasforge version, steps to reproduce, and what you expected to happen.
If numbers differ from Path of Building, compare the same build and settings and include
the PoB version. A small public example is ideal. Saved builds, codes, screenshots and
logs can expose character names, account names or local paths. Check them before sharing.
Keep private reference builds in the ignored `tests/reference/local/` folder.

## Run the desktop app on Windows

Install Git, [Bun](https://bun.sh/) (CI uses 1.4.5), and the
[Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/), including
MSVC C++ Build Tools, WebView2 and stable Rust with the MSVC toolchain.

Fork [Atlasforge](https://github.com/janhoff2000/poe2-atlasforge/fork) on GitHub.
In PowerShell, replace YOUR-USERNAME with your GitHub handle and choose a branch name
that describes the change.

```powershell
git clone --branch dev --recurse-submodules https://github.com/YOUR-USERNAME/poe2-atlasforge.git
cd poe2-atlasforge
git remote add upstream https://github.com/janhoff2000/poe2-atlasforge.git
git switch -c fix/tree-search
rustup component add clippy
cd app
bun install --frozen-lockfile
bun tauri dev
```

If you already have a clone, start a new branch from the latest upstream `dev`.
Run `git submodule update --init engine/pob2` from the repository root after switching
branches to load the pinned engine version.

## Make a focused change

- Keep game calculations in the PoB engine. Send changes to `engine/pob2` to
  [PoB upstream](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2).
  Atlasforge's Lua integration lives in `crates/atlasforge-core/lua/api.lua`.
- Keep UI code in `app/src/`. Use the existing layout and text components.
  Edit Rust command types at their source. The `bindings_are_current` test regenerates
  `app/src/bindings.ts`. Review the generated diff and rerun verification.
- Use Bun for JavaScript dependencies and scripts. Follow the [project conventions](AGENTS.md)
  and include a regression test where practical.

## Check your work

From the repository root, run the same checks as the Windows CI job.

```powershell
bun scripts/verify.ts
```

This checks repository rules, Clippy, Rust tests, TypeScript and linting.
For UI changes, install Node.js for Playwright and run the [browser smoke tests](docs/browser-smoke-tests.md).

```powershell
cd app
bun x playwright install chromium
bun run smoke
```

The browser tests use recorded engine responses. Check native behavior such as saving
and reopening a build in the Windows app. Mention any checks you couldn't run.

## Send a pull request

Commit your changes and run `git push -u origin HEAD` from your branch.
Open a pull request from your fork into **janhoff2000/poe2-atlasforge → dev**.
Link the issue if there is one, explain how to reproduce the result, and include
before and after screenshots for visual changes. Push follow-up commits to the same branch.

On pushes and pull requests to `dev`, GitHub Actions checks the marketing site
when files under `website/` change. Changes outside that folder trigger Windows
verification and Chromium smoke tests. Changes in both areas trigger both workflows.
A maintainer may need to approve the first CI run from a fork.
Maintainers handle releases from `dev` to `main`.

Contributions are welcome under the project's [MIT license](LICENSE).

# Browser smoke tests

## Sample build

The sample comes from the **Path of Building Code** in [Ronarray’s PoE2 1.0 Cyclone / Charged Slash guide on Mobalytics](https://mobalytics.gg/poe-2/builds/cyclone-duelist-build-leveling-starter).
The published export is a level 61 Duelist (Master at Arms) with **Parry** selected. The guide title and the selected skill differ. The copy in `app/e2e/duelist.pob` omits PoB’s last character hash. The build data is unchanged. Tests do not contact Mobalytics.

## Run locally

Install Bun, Node.js, stable Rust with Cargo, and a C/C++ toolchain for the embedded LuaJIT engine. From the repository root run

```sh
git submodule update --init engine/pob2
cd app
bun install --frozen-lockfile
bun x playwright install chromium
bun run smoke
```

On Linux with system Chromium and its libraries, skip the browser download and use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium bun run smoke`. Use `bun run smoke:optimize` for the Optimize scenario alone.

Playwright starts the review server on port 1420 or reuses it outside CI. Stop any ordinary Vite server on that port first. For manual review, run `bun run review` from `app/` and open **Duelist 1.0**. Restart the review server after changing the build code, Rust or PoB.

## Coverage

Each test pastes the pinned code through **Paste build code → Load build** at 1280×820 and 900×600. PNGs are attached under `app/test-results/`.

| Scenario | What the test checks |
| --- | --- |
| Import | Verify the class portrait draws, Parry is selected, and Home shows Master at Arms, Herald of Blood, 84 spent passives and 1,817 Life in the stats column. |
| Allocate and undo | Zoom in on Attack Speed (node 97) just below the Duelist start, check the tooltip, allocate it, then undo. Verify 84 → 85 → 84 spent points and the Undo and Redo controls. |
| Optimize | Switch the passive strategy from Extend to Refine and verify that Maximum refunds replaces Points to spend. |

## Where the engine runs

Before Vite starts, the Rust example `browser_fixture` imports the code with `Engine::load_build_code`, calculates the build, allocates the passive, and verifies Undo restores the original nodes. It records those responses, the tree layout, skills, equipment and gem icons under `app/node_modules/.cache/atlasforge`. It never saves a build in the user library.

Only the review Vite configuration loads the Tauri IPC mock. Each page replays the recorded results for this code and the tested node. The tree and portrait use artwork from the pinned PoB submodule. Arbitrary imports, other tree edits, native persistence and running optimizer searches need separate testing with the desktop app.

# Browser smoke tests

With Bun and Node.js installed, run these commands from the repository root.

```sh
cd app
bun install --frozen-lockfile
bun x playwright install chromium
bun run smoke
```

On Linux with system Chromium and its libraries already installed, skip the browser download and run `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium bun run smoke` from `app/`. Use `bun run smoke:optimize` for just the Optimize scenario.

Playwright starts Vite on port 1420 or reuses the local server there outside CI. Each scenario runs in a fresh Chromium page at 1280×820 and 900×600.

| Scenario | What the test checks |
| --- | --- |
| Open sample build | Open Smoke Ranger from the build library and verify the Home screen, passive points and Life total. |
| Allocate and undo | Hover the centre node on the WebGL tree, confirm the Fire Damage tooltip, click it and verify the spent point count rises from 3 to 4. Click Undo and verify the count returns to 3 and Redo is enabled. |
| Optimize | Switch the passive strategy from Extend to Refine and verify that Maximum refunds replaces Points to spend. |

The tests use the real React UI. The test page supplies synthetic Tauri IPC responses from `app/e2e/sample-build.ts` and a local texture for the desktop tree artwork. No public guide or personal build is required. These checks cover UI behavior only. They do not validate build code decoding, Rust calculations or optimizer results.

The Optimize screenshots are attached to the Playwright results under `app/test-results/`. Copy them before the next run.

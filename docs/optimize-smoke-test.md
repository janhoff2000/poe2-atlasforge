# Optimize browser smoke test

With Bun and Node.js installed, run from the repository root:

```sh
cd app
bun install --frozen-lockfile
bun x playwright install chromium
bun run smoke:optimize
```

On Linux with system Chromium and its libraries already installed, you can skip the browser download and run `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium bun run smoke:optimize` from `app/`.

Playwright starts Vite on port 1420 or reuses the local server there outside CI. Each viewport opens one synthetic build in the real React UI with Tauri IPC mocked in the test page. The test switches Optimize from Extend to Refine and checks that Maximum refunds replaces Points to spend. It does not run the Rust optimizer. The 1280×820 and 900×600 PNGs are attached to the test results under `app/test-results/`. Copy them before the next run.

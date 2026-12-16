import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:1420";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.smoke.ts",
  webServer: {
    command: "bun run dev --host 127.0.0.1 --port 1420 --strictPort --bypass-lock",
    url: baseURL,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
    reuseExistingServer: !process.env.CI,
  },
  use: { baseURL, browserName: "chromium", launchOptions: { executablePath } },
  projects: [
    { name: "1280x820", use: { viewport: { width: 1280, height: 820 } } },
    { name: "900x600", use: { viewport: { width: 900, height: 600 } } },
  ],
});

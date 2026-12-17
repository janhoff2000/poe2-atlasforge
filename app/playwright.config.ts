import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:1420";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.smoke.ts",
  webServer: {
    command: "bun run review --host 127.0.0.1",
    url: baseURL + "/review/data.json",
    timeout: 240_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
    reuseExistingServer: !process.env.CI,
  },
  use: { baseURL, browserName: "chromium", launchOptions: { executablePath } },
  projects: [
    { name: "1920x1080", metadata: { review: true }, use: { viewport: { width: 1920, height: 1080 } } },
    { name: "1280x820", use: { viewport: { width: 1280, height: 820 } } },
    { name: "900x600", use: { viewport: { width: 900, height: 600 } } },
  ],
});

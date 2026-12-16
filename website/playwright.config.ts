import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4173";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
export default defineConfig({
  testDir: "tests",
  webServer: {
    command: "bun run preview --host 127.0.0.1 --port 4173 --strictPort --bypass-lock",
    url: baseURL,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 960 } } },
    {
      name: "mobile",
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  use: { baseURL, launchOptions: executablePath ? { executablePath } : {} },
});

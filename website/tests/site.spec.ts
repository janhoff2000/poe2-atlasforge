import { test, expect } from "@playwright/test";
import release from "./fixtures/release.json" with { type: "json" };
test("download is available without scripts", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto(String(baseURL));
  await expect(page.getByRole("link", { name: "Download for Windows" })).toHaveAttribute(
    "href",
    release.url,
  );
  await page.close();
});
test("browse the planner and FAQ", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("landing.png"), fullPage: true });
  for (const name of ["Overview", "Optimize", "Passive tree"]) {
    const tab = page.getByRole("button", { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Expand screenshot" }).click();
    const viewer = page.getByRole("dialog", { name });
    await expect(viewer).toBeVisible();
    await viewer.getByRole("img").evaluate((img: HTMLImageElement) => img.decode());
    await viewer.getByRole("button", { name: "Close screenshot" }).click();
    await expect(viewer).toBeHidden();
  }
  await page.getByRole("link", { name: "FAQ" }).click();
  await expect(page.getByRole("heading", { name: "Frequently asked questions" })).toBeInViewport();
  await page.getByText("Is Atlasforge free?").click();
  await expect(page.getByText(/Yes. Atlasforge is free/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("scroll controls the paused hero in both directions", async ({ page }) => {
  await page.goto("/");
  await page.waitForSelector("main.animated");
  const time = () => page.locator("video").evaluate((video: HTMLVideoElement) => video.currentTime);
  await page.evaluate(() => window.scrollTo(0, innerHeight));
  await expect.poll(time).toBeGreaterThan(2);
  await expect(page.locator("video")).toHaveJSProperty("paused", true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(time).toBeLessThan(0.05);
  await page.getByRole("link", { name: "Explore features" }).click();
  await expect(page.getByRole("button", { name: "Passive tree", exact: true })).toBeInViewport();
});
test("reduced motion keeps the poster and skips video loading", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("video")).toHaveJSProperty("currentSrc", "");
  await expect(page.locator("main")).not.toHaveClass(/animated/);
  await expect(page.getByRole("link", { name: "Download for Windows" })).toBeInViewport();
});

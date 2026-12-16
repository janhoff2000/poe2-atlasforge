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
test("browse the planner and getting started guide", async ({ page }, info) => {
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
  await page.getByRole("link", { name: "Help" }).click();
  await expect(page.getByRole("heading", { name: "Getting started" })).toBeInViewport();
  await page.getByText("Is Atlasforge free?").click();
  await expect(page.getByText(/Yes. Atlasforge is free/)).toBeVisible();
  expect(errors).toEqual([]);
});

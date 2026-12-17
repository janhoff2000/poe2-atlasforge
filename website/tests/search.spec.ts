import { test, expect } from "@playwright/test";
import { guides } from "../src/guides";

const origin = "https://atlasforge.jandavidhoffmann.com";
test.describe("crawlable pages", () => {
  test.use({ javaScriptEnabled: false });
  test("sitemap, metadata and guide text work without scripts", async ({ page, request }) => {
    const robots = await request.get("/robots.txt");
    expect(await robots.text()).toContain(
      "User-agent: *\nAllow: /\n\nSitemap: " + origin + "/sitemap.xml",
    );
    const sitemap = await request.get("/sitemap.xml");
    const paths = ["/", ...guides.map((guide) => guide.path)];
    expect(
      Array.from((await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g), (match) => match[1]),
    ).toEqual(paths.map((path) => origin + path));
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const path of paths) {
      expect((await page.goto(path))?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", origin + path);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
        "content",
        origin + path,
      );
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
        "content",
        "summary_large_image",
      );
      const title = await page.title();
      expect(title).toContain("Wraeforge");
      expect(title).toContain("PoE2");
      await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
        "content",
        "Wraeforge for PoE2",
      );
      titles.add(title);
      const description = await page.locator('meta[name="description"]').getAttribute("content");
      expect(description).toBeTruthy();
      if (description) descriptions.add(description);
      if (path === "/") {
        const schema = JSON.parse(
          await page.locator('script[type="application/ld+json"]').innerText(),
        );
        await expect(page.locator("h1")).toHaveText("Wraeforge for PoE2");
        expect(schema["@graph"]).toContainEqual(
          expect.objectContaining({
            "@type": "WebSite",
            name: "Wraeforge for PoE2",
            url: origin + "/",
            about: { "@id": origin + "/#software" },
          }),
        );
        expect(schema["@graph"]).toContainEqual(
          expect.objectContaining({
            "@id": origin + "/#software",
            alternateName: ["Wraeforge for PoE2", "Atlasforge"],
            sameAs: "https://github.com/janhoff2000/poe2-atlasforge",
            "@type": "SoftwareApplication",
            name: "Wraeforge",
            offers: expect.objectContaining({ price: 0 }),
          }),
        );
        for (const guide of guides)
          await expect(page.locator('#guides a[href="' + guide.path + '"]')).toBeVisible();
      } else {
        await expect(page.locator("article h2")).toHaveCount(3);
        await expect(page.locator("article img")).toBeVisible();
      }
    }
    expect(titles.size).toBe(paths.length);
    expect(descriptions.size).toBe(paths.length);
  });
});

test("navigate all guides and return to the homepage", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  for (const guide of guides) {
    await page.getByRole("link", { name: guide.title, exact: true }).click();
    await expect(page.locator("h1")).toHaveText(guide.title);
    await page.locator("article img").evaluate((image: HTMLImageElement) => image.decode());
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (guide.path === "/poe2-mcp-server/")
      await page.screenshot({ path: info.outputPath("guide.png"), fullPage: true });
  }
  await page.getByRole("link", { name: /All Wraeforge guides/ }).click();
  await expect(page.locator("#guides")).toBeInViewport();
  expect(errors).toEqual([]);
});

import { expect, test } from "@playwright/test";
import { name, openSampleBuild } from "./sample-build";

test.beforeEach(async ({ page }) => {
  await openSampleBuild(page);
});

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => Reflect.get(window, "unexpected"))).toEqual([]);
  expect(await page.pageErrors()).toEqual([]);
});

test("Open sample build", async ({ page }) => {
  const home = page.getByRole("main", { name: "Home" });
  await expect(home.getByText(name, { exact: true }).first()).toBeVisible();
  await expect(home.getByLabel("Passive points")).toContainText("3 / 11");
  await expect(page.getByLabel("Character stats")).toContainText("320");
});

test("Allocate one passive and undo it", async ({ page }) => {
  // Supply a local texture for the desktop-only PoB artwork protocol.
  await page.route("http://pob.localhost/TreeData/1_0/passive.webp", route => route.fulfill({
    path: "public/gem-art/support/AddedFireDamageSupport.webp",
    headers: { "Access-Control-Allow-Origin": "*" },
  }));
  await page.getByRole("navigation").getByRole("button", { name: "Tree", exact: true }).click();
  const tree = page.getByRole("main", { name: "Tree" });
  const points = tree.getByLabel("Passive points");
  const undo = tree.getByRole("button", { name: "Undo", exact: true });
  const redo = tree.getByRole("button", { name: "Redo", exact: true });
  await expect(points).toContainText("3 / 11");
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();

  const canvas = tree.getByLabel("Passive tree", { exact: true });
  await canvas.hover();
  await expect(tree.getByText("Fire Damage", { exact: true })).toBeVisible();
  await canvas.click();
  await expect(points).toContainText("4 / 11");
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(points).toContainText("3 / 11");
  await expect(undo).toBeDisabled();
  await expect(redo).toBeEnabled();
});

test("Refine switches the passive budget to refunds", async ({ page }, info) => {
  await page.getByRole("navigation").getByRole("button", { name: "Optimize" }).click();
  const optimize = page.getByRole("main", { name: "Optimize" });
  const strategy = optimize.getByRole("radiogroup", { name: "Passive strategy" });
  const spend = optimize.getByRole("heading", { name: "Points to spend" });
  await expect(strategy.getByRole("radio", { name: "Extend" })).toBeChecked();
  await expect(spend).toBeVisible();

  const refine = strategy.getByRole("radio", { name: "Refine" });
  await refine.click();
  await expect(refine).toBeChecked();
  await expect(spend).toHaveCount(0);
  const refunds = optimize.getByRole("heading", { name: "Maximum refunds" });
  await expect(refunds).toBeVisible();
  await strategy.evaluate(element => element.scrollIntoView({ block: "start" }));
  await expect(refine).toBeInViewport();
  await expect(refunds).toBeInViewport();
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  const file = `optimize-${info.project.name}.png`;
  await page.screenshot({ path: info.outputPath(file), animations: "disabled" });
  await info.attach(file, { path: info.outputPath(file), contentType: "image/png" });
});

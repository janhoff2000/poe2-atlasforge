import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { TreeLayout } from "../src/engine";

const code = readFileSync("e2e/duelist.pob", "utf8").trim();

async function capture(page: Page, step: string, keepPointer = false) {
  const info = test.info();
  const file = `${step}-${info.project.name}.png`;
  if (!keepPointer) await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath(file), animations: "disabled" });
  await info.attach(file, { path: info.outputPath(file), contentType: "image/png" });
}

test.beforeEach(async ({ page }) => {
  if (test.info().tags.includes("@supports")) {
    await page.route("**/review/data.json", async route => {
      const response = await route.fetch();
      const data = await response.json();
      await route.fulfill({ response, json: { ...data, skills: data.supported } });
    });
  }
  await page.goto("/");
  await expect(page.getByText("Duelist 1.0", { exact: true })).toBeVisible();
  await capture(page, "library");
  await page.getByRole("button", { name: "Paste build code" }).click();
  await page.getByLabel("Build code", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Load build", exact: true }).click();
  await expect(page.getByRole("main", { name: "Home" })).toBeVisible();
  await expect(page.getByLabel("Skill the stats are for")).toContainText("Parry");

  // Wait for the class artwork to be drawn, not just for React to mount a blank canvas.
  const portrait = page.getByRole("navigation").locator("canvas");
  await expect.poll(() => portrait.evaluate((canvas: HTMLCanvasElement) =>
    canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data.some(v => v > 0),
  )).toBe(true);
});

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => Reflect.get(window, "unexpected"))).toEqual([]);
  expect(await page.pageErrors()).toEqual([]);
});

test("Import the 1.0 Duelist build", async ({ page }) => {
  const home = page.getByRole("main", { name: "Home" });
  await expect(home.getByText("Master at Arms", { exact: true })).toBeVisible();
  await expect(home.getByLabel("Passive points")).toContainText("84 spent");
  await expect(home.getByText("Herald of Blood", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Character stats")).toContainText("1,817");
  await capture(page, "home");
});

test("Show gem tiers in the skill list and details", { tag: "@supports" }, async ({ page }) => {
  await page.getByRole("navigation").getByRole("button", { name: "Skills", exact: true }).click();
  const list = page.getByRole("complementary", { name: "Skills" });
  const row = list.getByRole("button", { name: /Herald of Blood/ });
  await expect(row).toContainText("Lv 12 · Tier 4");
  await expect(row).toContainText("1 support · T1");
  await expect(list.getByRole("button", { name: /Parry/ })).not.toContainText("Tier");
  await row.getByText("1 support · T1").hover();
  await expect(page.getByRole("tooltip", { name: "Brutality I · Tier 1" })).toBeVisible();
  await row.click();
  await expect(page.getByText("Tier 4 · Requires character level 46")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Brutality I" }).last()).toContainText("Tier 1");
  await capture(page, "skills");
});

test("Delete a filtered inventory row and undo", async ({ page }) => {
  await page.getByRole("navigation").getByRole("button", { name: "Items", exact: true }).click();
  const inventory = page.getByRole("button", { name: /^Inventory \(/ });
  await inventory.click();
  const list = page.getByRole("list", { name: "Inventory items" });
  const rows = list.getByRole("listitem");
  const count = await rows.count();
  expect(count).toBeGreaterThan(1);
  await expect(list.getByRole("button", { name: /^Delete / })).toHaveCount(count);
  await page.getByLabel("Search inventory").fill("Phoenix Dome");
  await expect(rows).toHaveCount(1);
  const remove = list.getByRole("button", { name: /Delete Phoenix Dome/ });
  await remove.scrollIntoViewIfNeeded();
  await capture(page, "inventory");
  await remove.click();
  await expect(inventory).toHaveText(`Inventory (${count - 1})`);
  await expect(remove).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(inventory).toHaveText(`Inventory (${count})`);
  await expect(remove).toBeVisible();
});

test("Search PoE 2 Trade for equipped gear", async ({ page }) => {
  await page.getByRole("navigation").getByRole("button", { name: "Items", exact: true }).click();
  await page.getByRole("button", { name: "Buy similar" }).click();
  const dialog = page.getByRole("dialog", { name: "Buy similar" });
  await expect(dialog.getByLabel("League")).toHaveValue("Standard");
  const open = dialog.getByRole("button", { name: "Open trade search" });
  await expect(dialog.getByRole("radio", { name: "Similar" })).toBeChecked();
  for (const [name, rule] of [["Exact", "both limits"], ["Similar", "25%"], ["Budget", "10 Exalted Orbs"]]) {
    await dialog.getByRole("radio", { name }).hover();
    await expect(page.getByRole("tooltip").filter({ hasText: rule })).toBeVisible();
  }
  const base = dialog.getByRole("checkbox", { name: /Use specific base/ });
  await expect(base).not.toBeChecked();
  await dialog.getByRole("radio", { name: "Exact" }).click();
  await expect(base).toBeChecked();
  await expect(dialog.getByLabel("+145 to maximum Life max")).toHaveValue("145");
  await dialog.getByRole("radio", { name: "Budget" }).click();
  await expect(dialog.getByLabel("Max price (Exalted Orbs) max")).toHaveValue("10");
  await expect(dialog.getByRole("columnheader")).toHaveText(["Equipped item", "Search min", "Search max"]);
  const life = dialog.getByRole("row").filter({ hasText: "+145 to maximum Life" });
  await expect(life.getByRole("cell").nth(1).getByRole("spinbutton")).toHaveValue("87");
  await expect(dialog.getByRole("row").filter({ hasText: "Max price" }).getByRole("cell").nth(2).getByRole("spinbutton")).toHaveValue("10");
  await expect(base).not.toBeChecked();
  await expect(open).toBeEnabled();
  await expect(open).toBeInViewport({ ratio: 1 });
  await capture(page, "trade");
  await open.click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "openedTrade")))
    .toContain("https://www.pathofexile.com/trade2/search/poe2/Standard/");
});

test("Allocate one passive and undo it", async ({ page }) => {
  await page.getByRole("navigation").getByRole("button", { name: "Tree", exact: true }).click();
  const tree = page.getByRole("main", { name: "Tree" });
  const points = tree.getByLabel("Passive points");
  const undo = tree.getByRole("button", { name: "Undo", exact: true });
  const redo = tree.getByRole("button", { name: "Redo", exact: true });
  await expect(points).toContainText("84 spent");
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();

  const canvas = tree.getByLabel("Passive tree", { exact: true });
  const { nodes }: TreeLayout = await (await page.request.get("/review/layout.json")).json();
  const node = nodes.find(n => n.id === 97);
  if (!node) throw new Error("Missing Duelist Attack Speed passive");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Passive tree did not render");

  // Project the node into the initial fit-to-tree view. Zoom around it using the mouse.
  const xs = nodes.map(n => n.x);
  const ys = nodes.map(n => n.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  const scale = 0.95 * Math.min(box.width / width, box.height / height);
  const x = box.x + box.width / 2 + (node.x - Math.min(...xs) - width / 2) * scale;
  const y = box.y + box.height / 2 + (node.y - Math.min(...ys) - height / 2) * scale;
  await page.mouse.move(Math.round(x), Math.round(y));
  await page.mouse.wheel(0, -1800);
  await capture(page, "tree");
  await page.mouse.move(Math.round(x), Math.round(y));
  await expect(tree.getByText("Attack Speed", { exact: true })).toBeVisible();
  await page.mouse.click(Math.round(x), Math.round(y));
  await expect(points).toContainText("85 spent");
  await expect(undo).toBeEnabled();
  await capture(page, "allocated");
  await undo.click();
  await expect(points).toContainText("84 spent");
  await expect(undo).toBeDisabled();
  await expect(redo).toBeEnabled();
  await capture(page, "undo");
});

test("Refine switches the passive budget to refunds", async ({ page }) => {
  await page.getByRole("navigation").getByRole("button", { name: "Optimize" }).click();
  const optimize = page.getByRole("main", { name: "Optimize" });
  const strategy = optimize.getByRole("radiogroup", { name: "Passive strategy" });
  const spend = optimize.getByRole("heading", { name: "Points to spend" });
  await expect(strategy.getByRole("radio", { name: "Extend" })).toBeChecked();
  await expect(spend).toBeVisible();

  const refine = strategy.getByRole("radio", { name: "Refine" });
  await strategy.evaluate(element => element.scrollIntoView({ block: "start" }));
  await capture(page, "extend");
  await refine.click();
  await expect(refine).toBeChecked();
  await expect(spend).toHaveCount(0);
  const refunds = optimize.getByRole("heading", { name: "Maximum refunds" });
  await expect(refunds).toBeVisible();
  await strategy.evaluate(element => element.scrollIntoView({ block: "start" }));
  await expect(refine).toBeInViewport();
  await expect(refunds).toBeInViewport();
  await capture(page, "refine");
});

test("Connect a local AI assistant", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "AI assistants" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Connect an AI assistant" });
  const path = String.raw`C:\Users\O'Neil\PoE2 Wraeforge\atlasforge-mcp.exe`;
  const quoted = "'" + path.replaceAll("'", "''") + "'";
  await expect(dialog.getByText(path, { exact: true })).toBeVisible();
  await expect(dialog.getByText("codex mcp add wraeforge -- " + quoted)).toBeVisible();
  await capture(page, "assistant");
  await dialog.getByRole("radio", { name: "Claude Desktop" }).click();
  await expect(dialog.getByText(JSON.stringify({ mcpServers: { wraeforge: { command: path } } }, null, 2))).toBeVisible();
  await dialog.getByRole("radio", { name: "Claude Code" }).click();
  await expect(dialog.getByText("claude mcp add --transport stdio --scope user wraeforge -- " + quoted)).toBeVisible();
  await dialog.getByRole("radio", { name: "Gemini CLI" }).click();
  await expect(dialog.getByText("gemini mcp add --scope user wraeforge " + quoted)).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: async (value: string) => { Reflect.set(window, "copiedCommand", value); },
    } });
  });
  const copy = dialog.getByRole("button", { name: "Copy PowerShell command" });
  await expect(copy).toHaveText("");
  await copy.click();
  await expect(dialog.getByRole("button", { name: "Copied PowerShell command" })).toHaveText("");
  expect(await page.evaluate(() => Reflect.get(window, "copiedCommand"))).toBe("gemini mcp add --scope user wraeforge " + quoted);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("Rename from the header and library without changing the open build", async ({ page }) => {
  const dialog = page.getByRole("dialog", { name: "Rename build" });
  const input = dialog.getByLabel("Build name");
  await page.getByRole("button", { name: "Rename current build" }).click();
  await expect(input).toHaveValue("Imported build");
  await input.fill("   ");
  await expect(dialog.getByRole("button", { name: "Rename" })).toBeDisabled();
  await input.fill("Duelist 1.0");
  await input.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("already exists");
  await input.fill("League starter");
  await input.press("Enter");
  await expect(page.getByRole("heading", { name: "League starter", exact: true })).toBeVisible();
  await page.getByRole("navigation").getByRole("button", { name: "Open build", exact: true }).click();
  await page.getByRole("button", { name: "Rename Duelist 1.0 in Wraeforge" }).click();
  await input.fill("Another build");
  await dialog.getByRole("button", { name: "Rename" }).click();
  await expect(page.getByRole("button", { name: "Rename Another build in Wraeforge" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "League starter", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Rename League starter in Wraeforge" }).click();
  await capture(page, "rename");
  await input.fill("Final build");
  await input.press("Enter");
  await expect(page.getByRole("heading", { name: "Final build", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rename Final build in Wraeforge" })).toBeVisible();
});

test("Assistant save approval", async ({ page }) => {
  const cases = [
    [1, "AI - Duelist.xml", "Save build", null],
    [2, "Duelist 1.0.xml", "Escape", null],
    [3, "Imported build.xml", "Replace build", "Imported build.xml"],
    [4, "Duelist 1.0.xml", "Replace build", "Imported build.xml"],
    [5, "AI - Duelist (2).xml", "Save and open", "AI - Duelist (2).xml"],
  ] as const;
  for (const [id, destination, action, opened] of cases) {
    await page.evaluate(({ id, destination }) => {
      Reflect.get(window, "requestSave")({
        id,
        request: {
          destination,
          replace_library: destination.startsWith("AI -") ? null : "Wraeforge",
          character: "Level 50 Duelist\nMain skill: Parry",
        },
      });
    }, { id, destination });
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(destination)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    if (id === 1 || id === 3) await capture(page, id === 1 ? "save" : "replace");
    if (action === "Escape") await page.keyboard.press("Escape");
    else await dialog.getByRole("button", { name: action }).click();
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, "saveAnswer"))).toEqual([id, action !== "Escape"]);
    expect(await page.evaluate(() => Reflect.get(window, "openedPath") ?? null)).toEqual(opened);
  }
  await expect(page.getByText("AI - Duelist (2)", { exact: true }).first()).toBeVisible();
});

test("Filled rune sockets show their effects", async ({ page }) => {
  await page.getByRole("navigation").getByRole("button", { name: "Items", exact: true }).click();
  const armour = page.getByRole("button", { name: /^Body Armour:/ });
  await armour.click();
  const sockets = page.getByRole("list", { name: "Rune sockets" });
  await sockets.scrollIntoViewIfNeeded();
  const socket = sockets.getByRole("listitem").first();
  await socket.hover();
  const tip = page.getByRole("tooltip", { name: /^Greater Glacial Rune/ });
  await expect(tip).toContainText("Greater Glacial Rune");
  await expect(tip).toContainText("Requires: Level 30");
  await expect(tip).toContainText("Cold Resistance");
  await capture(page, "rune", true);

  await page.keyboard.press("Escape");
  await page.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);
  await socket.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("tooltip", { name: /^Lesser Glacial Rune/ })).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(socket).toBeFocused();

  await expect(tip).toContainText("Greater Glacial Rune");
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
  await armour.locator('[data-slot="tooltip-trigger"]').first().hover();
  await expect(tip).toContainText("Greater Glacial Rune");
});

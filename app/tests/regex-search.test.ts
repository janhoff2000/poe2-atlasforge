import { expect, test } from "bun:test";
import { catalogs, itemMods } from "../src/items/regex-catalog";
import { blank, buildRegex, modPattern, range, tradeLink } from "../src/items/regex-search";

test("numeric intervals preserve both endpoints and digit boundaries", () => {
  for (const [low, high] of [[0,0],[0,6],[1,16],[10,18],[25,125],[137,937],[101,9999]]) {
    const pattern = new RegExp("^" + range(low, high) + "$");
    for (let i = 0; i <= high + 1; i++) expect(pattern.test(String(i))).toBe(i >= low && i <= high);
  }
  expect(() => range(20, 10)).toThrow();
});

test("each catalog pattern matches its own line and filters roll ranges", () => {
  for (const mods of Object.values(catalogs)) {
    expect(new Set(mods.map(m => m.id)).size).toBe(mods.length);
    for (const mod of mods) {
      const [low, high] = mod.range.split("-").map(Number);
      const line = (value: string) => mod.label.replace("#", value);
      const regex = (value: string) => new RegExp(modPattern(mod, { exclude: false, values: [value] }, false), "i");
      expect(regex("").test(line(String(low))), mod.label).toBe(true);
      if (mod.range) {
        expect(regex(String(high)).test(line(String(high))), mod.label).toBe(true);
        expect(regex(String(high)).test(line(low + "(" + mod.range + ")")), mod.label).toBe(false);
      }
    }
  }
});

test("waystone exclusions and zero revives remain separate from positive requirements", () => {
  const s = blank();
  s.fields = { "Max revives": "0", "Min tier": "14", "Pack size": "10", Corruption: "Uncorrupted" };
  s.picks["2539290279"] = { exclude: false, values: [] };
  s.picks["2570249991"] = { exclude: true, values: [] };
  const query = buildRegex("Waystones", s, catalogs.Waystones);
  expect(query).toContain('"le: 0"');
  expect(query).toContain('"oure" "!siv"');
  expect(query).toContain("!corr");
  const url = new URL(tradeLink("Waystones", s, catalogs.Waystones));
  const { query: trade } = JSON.parse(url.searchParams.get("q")!);
  expect(trade.filters.map_filters.filters.map_packsize.min).toBe(10);
  expect(trade.stats[1].type).toBe("not");
});

test("tablets use current trade names and preserve map rolls and prices", () => {
  const s = blank();
  s.fields = { Breach: "1", Uses: "10", "Price in trade": "1", Currency: "divine", Max: "2" };
  s.picks["1210760818"] = { exclude: false, values: ["12"] };
  const url = new URL(tradeLink("Tablets", s, catalogs.Tablets));
  const { query } = JSON.parse(url.searchParams.get("q")!);
  expect(query.type).toBe("Breach Tablet");
  expect(query.filters.trade_filters.filters.price).toEqual({option: "divine", max: 2});
  expect(query.stats[0].filters[0].value.min).toBe(12);
  expect(query.stats[1].filters[0].value.min).toBe(10);
});

test("item tiers match ordinary and advanced text for two separate rolls", () => {
  const [mod] = itemMods({ similar: [], mods: [
    { level: 1, group: "lightning", kind: "Prefix", lines: ["Adds (1-2) to (17-25) Lightning Damage"] },
    { level: 80, group: "lightning", kind: "Prefix", lines: ["Adds (1-18) to (283-328) Lightning Damage"] },
  ]});
  expect(mod.tiers?.[0][0]).toContain("283");
  const regex = new RegExp(modPattern(mod, {exclude: false, values: ["5", "200"]}, false), "i");
  expect(regex.test("Adds 10 to 306 Lightning Damage")).toBe(true);
  expect(regex.test("Adds 10(1-18) to 306(283-328) Lightning Damage")).toBe(true);
  expect(regex.test("Adds 1 to 306 Lightning Damage")).toBe(false);
  expect(regex.test("Adds 10 to 30 Lightning Damage")).toBe(false);
});

test("hybrid item rolls keep decimal thresholds and require both lines in Match all", () => {
  const [mod] = itemMods({ similar: [], mods: [
    { level: 1, group: "hybrid", kind: "Prefix", lines: ["(1.2-1.6)% increased Damage", "+(1-5) to Accuracy Rating"] },
  ]});
  const s = blank();
  s.mode = 1;
  s.picks[mod.id] = { exclude: false, values: ["1.25", "3"] };
  const parts = buildRegex("Items", s, [mod]).slice(1, -1).split('" "').map(p => new RegExp(p, "i"));
  expect(parts).toHaveLength(2);
  for (const n of [1.19, 1.24, 1.25, 1.3, 2, 2.45]) {
    expect(parts[0].test(n + "% increased Damage")).toBe(n >= 1.25);
  }
  expect(parts[1].test("+2 to Accuracy Rating")).toBe(false);
  expect(parts[1].test("+3 to Accuracy Rating")).toBe(true);
});

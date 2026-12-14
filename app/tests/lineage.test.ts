import { expect, test } from "bun:test";
import { indexLineage, lineageWarning } from "../src/skills/lineage";

const catalog = [{ id: "special", lineage: true }, { id: "ordinary", lineage: false }];
const support = { name: "Support", gem_id: "special", support: true };
const group = {
  label: "",
  display_label: "",
  enabled: false,
  gems: [
    { name: "Cyclone", gem_id: "skill", support: false },
    support,
    { ...support, gem_id: "ordinary" },
  ],
};

test("the picker warns about socketed Lineage gems even in disabled groups", () => {
  const index = indexLineage(catalog, [group]);
  expect(index.has("ordinary")).toBe(false);
  expect(lineageWarning(index.get("special"), 1)).toContain("Cyclone");
  expect(lineageWarning(index.get("special"), 0)).toContain("this group");
  expect(lineageWarning(index.get("special"), 0, 1)).toBeUndefined();
});

test("each installed copy points to the other group until the duplicate is removed", () => {
  const other = { ...group, label: "Boss setup" };
  const copies = indexLineage(catalog, [group, other]).get("special");
  expect(lineageWarning(copies, 0, 1)).toContain("Boss setup");
  expect(lineageWarning(copies, 1, 1)).toContain("Cyclone");
  expect(lineageWarning(indexLineage(catalog, [other]).get("special"), 0, 1)).toBeUndefined();
});

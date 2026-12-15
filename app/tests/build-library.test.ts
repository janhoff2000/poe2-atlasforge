import { expect, test } from "bun:test";
import { describeBuild, filterLibraries } from "../src/engine";

const build = {
  name: "Current build", path: "Current build.xml", folder: "", modified: null,
  level: 50, class_name: "Duelist", ascendancy: "Master at Arms",
};

test("build labels keep the base class after ascending", () => {
  expect(describeBuild(build)).toBe("Level 50 Duelist (Master at Arms)");
  expect(describeBuild({ ...build, ascendancy: null })).toBe("Level 50 Duelist");
  expect(describeBuild({ ...build, class_name: null })).toBe("Level 50 Master at Arms");
});

test("a saved build can be found by class or ascendancy", () => {
  const libraries = [{ source: "Atlasforge", dir: "", error: null, builds: [build] }];
  for (const query of ["duelist", "master at arms", "Duelist Master at Arms"]) {
    expect(filterLibraries(libraries, query)).toEqual(libraries);
  }
  expect(filterLibraries(libraries, "Ranger")).toEqual([]);
});

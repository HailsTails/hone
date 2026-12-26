import { assert, describe, expect, it } from "vitest";

import { everyOk } from "../settings/every-ok.ts";
import {
  createUnmatchedFixtures,
  mapFixtureFilesToFolders,
  mapNameToFixturePlace,
  mapPathToFixturePlace,
} from "./fixture-files.ts";
import { createRepoPath } from "./repo-path.ts";

describe("mapNameToFixturePlace", () => {
  it.each([
    { name: "a name in a fixture folder", text: "test/fixtures/z\uDCFF.ts", place: "fixture" },
    { name: "a name beside the fixture folder", text: "test/z\uDCFF.ts", place: "checked" },
  ] as const)("places $name as $place, though Hone can't hold it as a path", ({ text, place }) => {
    const placed = mapNameToFixturePlace({ name: text, fixtures: ["fixtures"] });

    expect(placed).toBe(place);
  });
});

describe("mapPathToFixturePlace", () => {
  it.each([
    { name: "a file in a fixture folder", path: "src/basket/fixtures/order.ts", place: "fixture" },
    {
      name: "a file in a folder nested in a fixture folder",
      path: "fixtures/orders/large.ts",
      place: "fixture",
    },
    { name: "a file beside the fixture folder", path: "src/basket/order.ts", place: "checked" },
    {
      name: "a file named like the fixture folder",
      path: "src/basket/fixtures",
      place: "checked",
    },
    {
      name: "a file in a folder sharing the fixture folder's name as a prefix",
      path: "src/fixtures-old/order.ts",
      place: "checked",
    },
  ] as const)("places $name as $place", ({ path, place }) => {
    const judgedPath = createRepoPath(path);
    assert(judgedPath.outcome === "ok");

    const placed = mapPathToFixturePlace({ path: judgedPath.value, fixtures: ["fixtures"] });

    expect(placed).toBe(place);
  });

  it("checks every path when no fixture folder is declared", () => {
    const orderFile = createRepoPath("src/basket/fixtures/order.ts");
    assert(orderFile.outcome === "ok");

    const placed = mapPathToFixturePlace({ path: orderFile.value, fixtures: [] });

    expect(placed).toBe("checked");
  });
});

describe("mapFixtureFilesToFolders", () => {
  it("counts each fixture folder's files under the outermost folder a fixture name matches", () => {
    const order = createRepoPath("tests/fixtures/order.ts");
    assert(order.outcome === "ok");
    const refund = createRepoPath("tests/fixtures/__fixtures__/refund.ts");
    assert(refund.outcome === "ok");
    const large = createRepoPath("src/basket/test-fixtures/large.ts");
    assert(large.outcome === "ok");
    const small = createRepoPath("tests/fixtures/orders/small.ts");
    assert(small.outcome === "ok");
    const testsFixtures = createRepoPath("tests/fixtures");
    assert(testsFixtures.outcome === "ok");
    const basketFixtures = createRepoPath("src/basket/test-fixtures");
    assert(basketFixtures.outcome === "ok");

    const folders = mapFixtureFilesToFolders({
      files: [order.value, refund.value, large.value, small.value],
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
    });

    expect(folders).toEqual([
      { folder: testsFixtures.value, files: 3 },
      { folder: basketFixtures.value, files: 1 },
    ]);
  });
});

describe("createUnmatchedFixtures", () => {
  it("names a declared fixture folder that no file sits in, and not one a file sits in", () => {
    const files = everyOk({
      entries: ["src/basket/test-data/order.ts", "fixtures/refund.ts"] as const,
      resolve: createRepoPath,
    });
    assert(files.outcome === "ok");

    const unmatched = createUnmatchedFixtures({
      fixtures: ["test-data", "route-brackets", "samples"],
      trackedNames: files.value,
    });

    expect(unmatched).toEqual(["route-brackets", "samples"]);
  });

  it("names a fixture folder listed twice once", () => {
    const unmatched = createUnmatchedFixtures({
      fixtures: ["samples", "samples"],
      trackedNames: [],
    });

    expect(unmatched).toEqual(["samples"]);
  });

  it("counts a fixture folder that holds only a name Hone can't hold as matched", () => {
    const unmatched = createUnmatchedFixtures({
      fixtures: ["test-data"],
      trackedNames: ["src/test-data/z\uDCFF.ts"],
    });

    expect(unmatched).toEqual([]);
  });

  it("leaves out the usual fixture folders", () => {
    const unmatched = createUnmatchedFixtures({
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
      trackedNames: [],
    });

    expect(unmatched).toEqual([]);
  });

  it("does not match a file whose own name is the fixture folder's name", () => {
    const file = createRepoPath("src/test-data");
    assert(file.outcome === "ok");

    const unmatched = createUnmatchedFixtures({
      fixtures: ["test-data"],
      trackedNames: [file.value],
    });

    expect(unmatched).toEqual(["test-data"]);
  });
});

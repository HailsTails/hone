import { assert, describe, expect, it } from "vitest";

import { everyOk } from "../settings/every-ok.ts";
import {
  createUnmatchedFixtures,
  mapFixtureFilesToFolders,
  mapPathToFixturePlace,
} from "./fixture-files.ts";
import { createRepoPath } from "./repo-path.ts";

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
    const paths = everyOk({
      entries: [
        "tests/fixtures/order.ts",
        "tests/fixtures/__fixtures__/refund.ts",
        "src/basket/test-fixtures/large.ts",
        "tests/fixtures/orders/small.ts",
        "tests/fixtures",
        "src/basket/test-fixtures",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [order, refund, large, small, testsFixtures, basketFixtures] = paths.value;

    const folders = mapFixtureFilesToFolders({
      files: [order, refund, large, small],
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
    });

    expect(folders).toEqual([
      { folder: testsFixtures, files: 3 },
      { folder: basketFixtures, files: 1 },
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
      files: files.value,
    });

    expect(unmatched).toEqual(["route-brackets", "samples"]);
  });

  it("names a fixture folder listed twice once", () => {
    const unmatched = createUnmatchedFixtures({ fixtures: ["samples", "samples"], files: [] });

    expect(unmatched).toEqual(["samples"]);
  });

  it("leaves out the usual fixture folders", () => {
    const unmatched = createUnmatchedFixtures({
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
      files: [],
    });

    expect(unmatched).toEqual([]);
  });

  it("does not match a file whose own name is the fixture folder's name", () => {
    const file = createRepoPath("src/test-data");
    assert(file.outcome === "ok");

    const unmatched = createUnmatchedFixtures({ fixtures: ["test-data"], files: [file.value] });

    expect(unmatched).toEqual(["test-data"]);
  });
});

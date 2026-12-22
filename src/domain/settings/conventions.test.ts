import { describe, expect, it } from "vitest";

import { DEFAULT_CONVENTIONS, LAYER_ROLES } from "./conventions.ts";

describe("DEFAULT_CONVENTIONS", () => {
  it("holds no generated folders, no layers and no contexts, counts .test and .spec files as tests, and names the usual test-data folders as fixtures", () => {
    expect(DEFAULT_CONVENTIONS).toEqual({
      generated: [],
      layers: [],
      contexts: [],
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
    });
  });
});

it("lists the roles a layer takes", () => {
  expect(LAYER_ROLES).toEqual(["domain", "application", "adapters", "root"]);
});

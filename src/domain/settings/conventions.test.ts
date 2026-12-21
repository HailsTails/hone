import { describe, expect, it } from "vitest";

import { CONVENTION_KEYS, DEFAULT_CONVENTIONS, LAYER_ROLES } from "./conventions.ts";

describe("DEFAULT_CONVENTIONS", () => {
  it("holds no generated folders and no layers, counts .test and .spec files as tests, and names the usual test-data folders as fixtures", () => {
    expect(DEFAULT_CONVENTIONS).toEqual({
      generated: [],
      layers: [],
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
    });
  });
});

it("lists the conventions a settings file declares", () => {
  expect(CONVENTION_KEYS).toEqual(["generated", "layers", "testFiles", "fixtures"]);
});

it("lists the roles a layer takes", () => {
  expect(LAYER_ROLES).toEqual(["domain", "application", "adapters", "root"]);
});

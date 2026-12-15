import { describe, expect, it } from "vitest";

import { DEFAULT_CONVENTIONS } from "./conventions.ts";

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

import { describe, expect, it } from "vitest";

import { DEFAULT_CONVENTIONS } from "./conventions.ts";

describe("DEFAULT_CONVENTIONS", () => {
  it("holds no generated folders and no layers, counts .test and .spec files as tests, names no fixture folder and chooses no casing", () => {
    expect(DEFAULT_CONVENTIONS).toEqual({
      generated: [],
      layers: [],
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      fixtures: [],
      casing: [],
    });
  });
});

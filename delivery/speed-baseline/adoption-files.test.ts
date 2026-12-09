import { describe, expect, it } from "vitest";

import { ADOPTION_FILE_PATHSPECS } from "./adoption-files.ts";

describe("ADOPTION_FILE_PATHSPECS", () => {
  it("names the records folder at the root, and settings and every projection at any depth", () => {
    const pathspecs = ADOPTION_FILE_PATHSPECS;

    expect(pathspecs).toEqual([
      "hone-records",
      ":(glob)**/hone.config.json",
      ":(glob)**/hone.oxlint.json",
      ":(glob)**/hone.eslint.mjs",
      ":(glob)**/hone.eslint.d.mts",
      ":(glob)**/hone.eslint.checks.mjs",
      ":(glob)**/hone.eslint.checks.d.mts",
      ":(glob)**/hone.eslint.ts",
      ":(glob)**/hone.eslint.checks.ts",
    ]);
  });
});

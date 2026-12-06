import { describe, expect, it } from "vitest";

import { FORMATTED_FILE_PATHSPECS } from "./formatted-files.ts";

describe("FORMATTED_FILE_PATHSPECS", () => {
  it("names the records folder at the root, and settings and every projection at any depth", () => {
    const pathspecs = FORMATTED_FILE_PATHSPECS;

    expect(pathspecs).toEqual([
      "hone-records",
      ":(glob)**/hone.config.json",
      ":(glob)**/hone.oxlint.json",
      ":(glob)**/hone.eslint.mjs",
      ":(glob)**/hone.eslint.d.mts",
      ":(glob)**/hone.eslint.ts",
    ]);
  });
});

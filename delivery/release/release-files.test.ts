import { describe, expect, it } from "vitest";

import { MANIFEST_FILE } from "./release-files.ts";

describe("MANIFEST_FILE", () => {
  it("names the package manifest a release reads and versions at the repository root", () => {
    expect(MANIFEST_FILE).toBe("package.json");
  });
});

import { describe, expect, it } from "vitest";

import { MANIFEST_FILE, mapVersionToManifestField } from "./release-files.ts";

describe("MANIFEST_FILE", () => {
  it("names the package manifest a release reads and versions at the repository root", () => {
    expect(MANIFEST_FILE).toBe("package.json");
  });
});

describe("mapVersionToManifestField", () => {
  it("writes the version field as package.json holds it", () => {
    const field = mapVersionToManifestField({ version: "1.2.0-pre.3" });

    expect(field).toBe('"version": "1.2.0-pre.3"');
  });
});

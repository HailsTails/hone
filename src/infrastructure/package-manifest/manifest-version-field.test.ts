import { describe, expect, it } from "vitest";

import { mapVersionToManifestField } from "./manifest-version-field.ts";

describe("mapVersionToManifestField", () => {
  it("writes the version field as package.json holds it", () => {
    const field = mapVersionToManifestField({ version: "1.2.0-pre.3" });

    expect(field).toBe('"version": "1.2.0-pre.3"');
  });
});

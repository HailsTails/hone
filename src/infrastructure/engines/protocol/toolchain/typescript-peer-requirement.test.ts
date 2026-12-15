import { describe, expect, it } from "vitest";

import { loadInstalledTypescript } from "./typescript-peer-requirement.ts";

describe("loadInstalledTypescript", () => {
  it("reads the version of the typescript Hone resolves", async () => {
    const loaded = await loadInstalledTypescript();

    expect(loaded).toEqual({ default: { version: "6.0.3" } });
  });
});

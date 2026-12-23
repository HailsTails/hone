import { describe, expect, it } from "vitest";

import { checkSettingsWireSchema } from "./check-settings-wire.ts";

describe("checkSettingsWireSchema", () => {
  it("keeps each check's settings under its address as written", () => {
    const document = {
      "loop-keyword#loops": { edition: "2" },
      "team/no-tmp-file#tmp-paths": { folders: ["tmp"], depth: 3 },
    };

    const parsed = checkSettingsWireSchema.safeParse(document);

    expect(parsed).toEqual({ success: true, data: document });
  });

  it.each([
    { name: "a key that is no check address", document: { "CD-15": { edition: "2" } } },
    { name: "settings that are not an object", document: { "loop-keyword#loops": "2" } },
  ])("refuses $name", ({ document }) => {
    const parsed = checkSettingsWireSchema.safeParse(document);

    expect(parsed.success).toBe(false);
  });
});

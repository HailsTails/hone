import { describe, expect, it } from "vitest";

import { versionOneSelectionFailureSchema } from "./version-one-selection-failure-schema.ts";

describe("versionOneSelectionFailureSchema", () => {
  it.each([
    { kind: "mechanism-not-allowed", address: "loop-keyword#loops", mechanism: "eslint" },
    { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "walker" },
  ])("reads a version 1 selection failure of kind $kind back whole", (failure) => {
    const parsed = versionOneSelectionFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses a mechanism Hone has no engine for", () => {
    const failure = { kind: "piece-missing", address: "loop-keyword#loops", mechanism: "biome" };

    const parsed = versionOneSelectionFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });

  it("refuses a selection failure without its address", () => {
    const failure = { kind: "mechanism-not-allowed", mechanism: "eslint" };

    const parsed = versionOneSelectionFailureSchema.safeParse(failure);

    expect(parsed.success).toBe(false);
  });
});

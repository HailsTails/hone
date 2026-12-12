import { describe, expect, it } from "vitest";

import { checkChoiceRefusalSchema } from "./check-choice-refusal-schema.ts";

describe("checkChoiceRefusalSchema", () => {
  it.each([
    { kind: "unknown-check", address: "claimed-type#casts" },
    {
      kind: "engine-not-allowed",
      address: "date-used-directly#clock-sources",
      engine: "eslint",
      engines: ["walker"],
    },
    {
      kind: "duplicate-check",
      key: "checkSettings",
      address: "claimed-type#cast-expressions",
      prefixedAddress: "hone/claimed-type#cast-expressions",
    },
    {
      kind: "check-settings-refused",
      address: "claimed-type#cast-expressions",
      listing: "not-adopted",
    },
    {
      kind: "forfeiture-override-refused",
      address: "long-function#function-length",
      listing: "unlisted",
    },
    {
      kind: "convention-undeclared",
      address: "inner-layer-imports-outer#layer-order",
      key: "layers",
    },
  ])("reads $kind back as it was written", (refusal) => {
    const parsed = checkChoiceRefusalSchema.safeParse(refusal);

    expect(parsed).toEqual({ success: true, data: refusal });
  });

  it("refuses a listing the settings do not have", () => {
    const refusal = {
      kind: "check-settings-refused",
      address: "claimed-type#cast-expressions",
      listing: "half-run",
    };

    const parsed = checkChoiceRefusalSchema.safeParse(refusal);

    expect(parsed).toMatchObject({ success: false });
  });
});

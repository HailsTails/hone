import { describe, expect, it } from "vitest";

import { checkAddressSchema } from "./check-address-schema.ts";

describe("checkAddressSchema", () => {
  it("reads a symptom and check address", () => {
    const parsed = checkAddressSchema.safeParse("loop-keyword#loop-statement");

    expect(parsed).toEqual({ success: true, data: "loop-keyword#loop-statement" });
  });

  it("refuses text with no check named after the symptom", () => {
    const parsed = checkAddressSchema.safeParse("loop-keyword");

    expect(parsed.success).toBe(false);
  });
});

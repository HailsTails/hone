import { assert, describe, expect, it } from "vitest";

import { listedAddressSchema, listedAddressTextSchema } from "./listed-address.ts";

describe("listedAddressSchema", () => {
  it.each([
    { text: "loop-keyword#loops", address: { ruleSet: "hone", check: "loop-keyword#loops" } },
    { text: "hone/loop-keyword#loops", address: { ruleSet: "hone", check: "loop-keyword#loops" } },
  ] as const)("reads $text as the check it names in its rule set", ({ text, address }) => {
    const parsed = listedAddressSchema.parse(text);

    expect(parsed).toEqual(address);
  });

  it("reads team/no-tmp-file#tmp-paths as the check it names in its rule set", () => {
    const parsed = listedAddressSchema.parse("team/no-tmp-file#tmp-paths");

    expect(parsed).toEqual({ ruleSet: { name: "team" }, check: "no-tmp-file#tmp-paths" });
  });

  it.each([
    { text: "loop-keyword" },
    { text: "a/b/loop-keyword#loops" },
    { text: "loop-keyword#loops#again" },
    { text: "#loops" },
  ] as const)("refuses $text, which is not [<ruleSet>/]<symptom>#<check>", ({ text }) => {
    const parsed = listedAddressSchema.safeParse(text);

    assert(!parsed.success);
    expect(parsed.error.issues).toEqual([
      {
        code: "invalid_format",
        format: "listed-address",
        path: [],
        message: "Invalid listed-address",
      },
    ]);
  });
});

describe("listedAddressTextSchema", () => {
  it("keeps the text of an address as written", () => {
    const parsed = listedAddressTextSchema.safeParse("team/no-tmp-file#tmp-paths");

    expect(parsed).toEqual({ success: true, data: "team/no-tmp-file#tmp-paths" });
  });

  it("refuses text that is no check address", () => {
    const parsed = listedAddressTextSchema.safeParse("a/b/loop-keyword#loops");

    expect(parsed.success).toBe(false);
  });
});

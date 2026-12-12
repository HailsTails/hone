import { describe, expect, it } from "vitest";

import type { ListedAddress } from "../../domain/settings/listed-address.ts";
import { listedAddressSchema } from "./listed-address.ts";

describe("listedAddressSchema", () => {
  it.each<{ readonly text: string; readonly address: ListedAddress }>([
    { text: "loop-keyword#loops", address: { ruleSet: "hone", check: "loop-keyword#loops" } },
    { text: "hone/loop-keyword#loops", address: { ruleSet: "hone", check: "loop-keyword#loops" } },
  ])("reads $text as the check it names in its rule set", ({ text, address }) => {
    const parsed = listedAddressSchema.parse(text);

    expect(parsed).toEqual(address);
  });

  it("reads team/no-tmp-file#tmp-paths as the check it names in its rule set", () => {
    const parsed = listedAddressSchema.parse("team/no-tmp-file#tmp-paths");

    expect(parsed).toEqual({ ruleSet: { name: "team" }, check: "no-tmp-file#tmp-paths" });
  });

  it.each<{ readonly text: string }>([
    { text: "loop-keyword" },
    { text: "a/b/loop-keyword#loops" },
    { text: "loop-keyword#loops#again" },
    { text: "#loops" },
  ])("refuses $text, which is not [<ruleSet>/]<symptom>#<check>", ({ text }) => {
    const parsed = listedAddressSchema.safeParse(text);

    expect(parsed).toMatchObject({
      success: false,
      error: {
        issues: [{ message: "is not a check address of the form [<ruleSet>/]<symptom>#<check>" }],
      },
    });
  });
});

import { describe, expect, it } from "vitest";

import { whyChainFormOf } from "./version-one-why-chain.ts";

describe("whyChainFormOf", () => {
  it.each([
    {
      label: "a chain with a readback and a rootCheck",
      form: "causal",
      chain: { rootCheck: "src/a.ts:3", readback: "therefore" },
    },
    { label: "a chain with only a rootCheck", form: "causal", chain: { rootCheck: "src/a.ts:3" } },
    { label: "a chain with only a readback", form: "causal", chain: { readback: "therefore" } },
    { label: "a chain with neither", form: "legacy", chain: { owner: "Helen" } },
    { label: "a value that is not a chain", form: "causal", chain: "five whys" },
  ])("reads $label as $form", ({ form, chain }) => {
    const read = whyChainFormOf({ chain });

    expect(read).toBe(form);
  });
});

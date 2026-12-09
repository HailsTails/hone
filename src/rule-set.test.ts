import { describe, expect, it } from "vitest";

import { readRuleChains } from "./rule-set.ts";

describe("rule-set.ts, the chain lookup wired over the default ports", () => {
  it("gives a check address its symptom with that symptom's correct uses, read from this repository", () => {
    const name = "ambient-randomness#random-call";

    const chains = readRuleChains({ repo: ".", name });

    expect(chains).toMatchObject({
      outcome: "ok",
      value: [
        {
          kind: "check",
          check: { name: "random-call" },
          symptom: {
            name: "ambient-randomness",
            correctUses: [{ kind: { name: "authorised-location" } }],
          },
        },
      ],
    });
  });

  it("gives a rule the symptoms that may indicate it", () => {
    const name = "doer-or-orchestrator";

    const chains = readRuleChains({ repo: ".", name });

    expect(chains).toMatchObject({
      outcome: "ok",
      value: [
        {
          kind: "rule",
          rule: { name: "doer-or-orchestrator" },
          symptoms: expect.arrayContaining([expect.objectContaining({ name: "tangled-function" })]),
        },
      ],
    });
  });
});

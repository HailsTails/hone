import { describe, expect, it } from "vitest";

import { readRuleChains } from "./rule-set.ts";

describe("rule-set.ts, the chain lookup wired over the default ports", () => {
  it("gives a check address its check and symptom, each with its file, and the symptom's correct uses, read from this repository", () => {
    const name = "ambient-randomness#random-call";

    const chains = readRuleChains({ repo: ".", name });

    expect(chains).toMatchObject({
      outcome: "ok",
      value: [
        {
          kind: "check",
          check: {
            name: "random-call",
            page: expect.stringMatching(
              /rules[\\/]typescript[\\/]symptoms[\\/]ambient-randomness[\\/]random-call\.md$/,
            ),
          },
          symptom: {
            name: "ambient-randomness",
            sourceFile: expect.stringMatching(
              /rules[\\/]typescript[\\/]symptoms[\\/]ambient-randomness\.md$/,
            ),
            correctUses: [{ kind: { name: "authorised-location" } }],
          },
        },
      ],
    });
  });

  it("gives a rule its file and the symptoms that may indicate it", () => {
    const name = "doer-or-orchestrator";

    const chains = readRuleChains({ repo: ".", name });

    expect(chains).toMatchObject({
      outcome: "ok",
      value: [
        {
          kind: "rule",
          rule: {
            name: "doer-or-orchestrator",
            sourceFile: expect.stringMatching(/rules[\\/]rules[\\/]doer-or-orchestrator\.md$/),
          },
          symptoms: expect.arrayContaining([expect.objectContaining({ name: "tangled-function" })]),
        },
      ],
    });
  });
});

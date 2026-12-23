import { describe, expect, it } from "vitest";

import { readRuleChains } from "./rule-set.ts";

describe("rule-set.ts, a chain lookup that cannot read the repository", () => {
  it("gives a repository with no settings as a chain not read, naming the folder", () => {
    const name = "doer-or-orchestrator";

    const chains = readRuleChains({ repo: "/no/such/repo", name });

    expect(chains).toEqual({
      outcome: "failed",
      error: {
        kind: "chain-not-read",
        detail: expect.stringMatching(/^load failure: config-absent \S*no[\\/]such[\\/]repo\b/u),
      },
    });
  });
});

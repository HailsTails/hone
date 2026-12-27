import { describe, expect, it } from "vitest";

import { createClauseAddress } from "./create-clause-address.ts";

describe("createClauseAddress", () => {
  it("builds an address in Hone's own rule set from its text", () => {
    const address = createClauseAddress("CD-17#clock-sources");

    expect(address).toEqual({
      outcome: "ok",
      value: { ruleSet: "hone", discipline: "CD-17", clause: "clock-sources" },
    });
  });

  it("builds an address in a team's rule set from its text", () => {
    const address = createClauseAddress("acme/CD-1a#casts");

    expect(address).toEqual({
      outcome: "ok",
      value: { ruleSet: { name: "acme" }, discipline: "CD-1a", clause: "casts" },
    });
  });

  it("builds an address named after Hone's own rule set in Hone's own rule set", () => {
    const address = createClauseAddress("hone/CD-2#cast-expressions");

    expect(address).toEqual({
      outcome: "ok",
      value: { ruleSet: "hone", discipline: "CD-2", clause: "cast-expressions" },
    });
  });
});

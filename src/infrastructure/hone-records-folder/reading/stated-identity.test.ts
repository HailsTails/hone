import { describe, expect, it } from "vitest";

import { readStatedIdentity } from "./stated-identity.ts";

const ENTRY = {
  answers: "outside-party-imported#party-imports",
  file: "src/a.ts",
  outsideParty: "zod",
  targetType: "Order",
  flaggedNames: ["first", "last"],
  pattern: "^a",
};

describe("what a refused entry states of its location", () => {
  it("reads each field that places the location, and none of the rest", () => {
    const stated = readStatedIdentity({ entry: { ...ENTRY, owes: 1, whyChain: "none" } });

    expect(stated).toEqual({
      ...ENTRY,
      answers: {
        reaches: "one-check",
        symptom: "outside-party-imported",
        check: "party-imports",
      },
    });
  });

  it("leaves out each field it can't read, keeping the others", () => {
    const stated = readStatedIdentity({
      entry: {
        ...ENTRY,
        answers: "Outside party",
        file: "../a.ts",
        outsideParty: 1,
        flaggedNames: [],
        pattern: null,
      },
    });

    expect(stated).toEqual({ targetType: "Order" });
  });

  it("leaves out a target type it can't read, keeping the others", () => {
    const stated = readStatedIdentity({
      entry: { file: "src/a.ts", outsideParty: "zod", targetType: 2, pattern: "^a" },
    });

    expect(stated).toEqual({ file: "src/a.ts", outsideParty: "zod", pattern: "^a" });
  });

  it("states nothing for an entry that isn't an object", () => {
    const stated = readStatedIdentity({ entry: "claimed-type" });

    expect(stated).toEqual({});
  });
});

import { describe, expect, it } from "vitest";

import type { CarriedEntry } from "../../../application/ports/records/written-records.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import { mapEntriesToCarveOuts } from "./carve-out-entries.ts";

describe("mapEntriesToCarveOuts", () => {
  it("reads a file carve-out's clause and file, carrying the entry word for word", () => {
    const entry: CarriedEntry = {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "src/a.ts",
      reason: "legacy loop",
    };

    const carveOuts = mapEntriesToCarveOuts({ entries: [entry] });

    expect(carveOuts).toEqual([
      {
        carveOut: "read",
        clause: {
          ruleSet: TOOL_RULE_SET,
          discipline: "CD-15",
          clause: "loops",
        },
        file: "src/a.ts",
        entry,
      },
    ]);
  });

  it("gives nothing for an authorised location or a clause-wide carve-out", () => {
    const entries: readonly CarriedEntry[] = [
      { kind: "authorised-location", clause: "CD-15#loops", file: "src/a.ts", reason: "kept" },
      { kind: "clause-wide-carve-out", clause: "CD-15#loops", reason: "generated" },
    ];

    const carveOuts = mapEntriesToCarveOuts({ entries });

    expect(carveOuts).toEqual([]);
  });

  it("keeps a file carve-out whose clause or file does not parse as unreadable", () => {
    const badClause: CarriedEntry = {
      kind: "file-carve-out",
      clause: "not a clause",
      file: "src/a.ts",
    };
    const badFile: CarriedEntry = {
      kind: "file-carve-out",
      clause: "CD-15#loops",
      file: "/absolute.ts",
    };

    const carveOuts = mapEntriesToCarveOuts({ entries: [badClause, badFile] });

    expect(carveOuts).toEqual([
      { carveOut: "unreadable", entry: badClause },
      { carveOut: "unreadable", entry: badFile },
    ]);
  });
});

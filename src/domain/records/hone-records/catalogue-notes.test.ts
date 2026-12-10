import { assert, describe, expect, it } from "vitest";

import type { CheckAddress, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type { WhyChain } from "../why-chain.ts";
import { mapAuthorisedLocationToCatalogueNotes } from "./catalogue-notes.ts";
import type { AuthorisedLocation } from "./hone-record.ts";

describe("mapAuthorisedLocationToCatalogueNotes", () => {
  it("notes nothing for a stated location whose check and case are the catalogue's", () => {
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");

    const claimedType: SymptomAddress = { ruleSet: "hone", name: "claimed-type" };
    const castCheck: CheckAddress = { name: "cast-expressions", symptom: claimedType };
    const why = { why: "Why?", because: "Because.", evidence: "src/a.ts:1" };
    const whyChain: WhyChain = {
      whys: [why, why, why, why, why],
      rootCause: "A root cause.",
      rootEvidence: "Root evidence.",
      readback: "A readback.",
      owner: "the team",
    };
    const record: AuthorisedLocation = {
      kind: "authorised-location",
      symptom: claimedType,
      reach: { reaches: "one-check", check: castCheck },
      file: schemasFile.value,
      holding: {
        binding: {},
        held: "stated",
        owing: {
          matches: "the-catalogue",
          case: {
            ruleSet: TOOL_RULE_SET,
            name: "gives-a-value-its-type",
            title: "Gives a value its type",
            standing: "accepted",
            owes: [],
          },
          owes: {
            kind: "principle",
            principle: {
              ruleSet: TOOL_RULE_SET,
              name: "the-type-checker-proves-it",
              title: "The type checker proves it",
            },
          },
        },
        whyChain,
      },
    };

    const notes = mapAuthorisedLocationToCatalogueNotes({ record });

    expect(notes).toEqual([]);
  });

  it("notes a check the catalogue does not hold, then a case it does not hold", () => {
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");

    const claimedType: SymptomAddress = { ruleSet: "hone", name: "claimed-type" };
    const why = { why: "Why?", because: "Because.", evidence: "src/a.ts:1" };
    const whyChain: WhyChain = {
      whys: [why, why, why, why, why],
      rootCause: "A root cause.",
      rootEvidence: "Root evidence.",
      readback: "A readback.",
      owner: "the team",
    };
    const record: AuthorisedLocation = {
      kind: "authorised-location",
      symptom: claimedType,
      reach: { reaches: "unknown-check", check: "no-such-check" },
      file: schemasFile.value,
      holding: {
        binding: {},
        held: "stated",
        owing: {
          matches: "not-the-catalogue",
          note: { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
        },
        whyChain,
      },
    };

    const notes = mapAuthorisedLocationToCatalogueNotes({ record });

    expect(notes).toEqual([
      { kind: "unknown-check", symptom: claimedType, check: "no-such-check" },
      { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
    ]);
  });
});

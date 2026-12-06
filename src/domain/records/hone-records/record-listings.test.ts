import { assert, describe, expect, it } from "vitest";

import type { CheckAddress, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { WhyChain } from "../why-chain.ts";
import type { AuthorisedLocation, PlacedRecord } from "./hone-record.ts";
import { carriedListingOf, catalogueNotesOf } from "./record-listings.ts";

describe("catalogueNotesOf", () => {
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
            name: "gives-a-value-its-type",
            title: "Gives a value its type",
            standing: "accepted",
            owes: [],
          },
          owes: {
            kind: "principle",
            principle: { name: "the-type-checker-proves-it", title: "The type checker proves it" },
          },
        },
        whyChain,
      },
    };

    const notes = catalogueNotesOf({ record });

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

    const notes = catalogueNotesOf({ record });

    expect(notes).toEqual([
      { kind: "unknown-check", symptom: claimedType, check: "no-such-check" },
      { kind: "unknown-case", case: "needs-it-here", owes: "declared-not-asserted" },
    ]);
  });
});

describe("carriedListingOf", () => {
  it("lists a carried authorised location by its place with what it lacks and its standing", () => {
    const authorisedFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(authorisedFile.outcome === "ok");
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");

    const claimedType: SymptomAddress = { ruleSet: "hone", name: "claimed-type" };
    const castCheck: CheckAddress = { name: "cast-expressions", symptom: claimedType };
    const records: readonly PlacedRecord[] = [
      {
        place: { file: authorisedFile.value, index: 0 },
        record: {
          kind: "authorised-location",
          symptom: claimedType,
          reach: { reaches: "one-check", check: castCheck },
          file: schemasFile.value,
          holding: {
            binding: {},
            held: "carried",
            entry: { kind: "authorised-location" },
            lacks: ["case", "owes", "whyChain"],
            standing: { judgement: "established" },
          },
        },
      },
    ];

    const listing = carriedListingOf({ records });

    expect(listing).toEqual([
      {
        place: { file: authorisedFile.value, index: 0 },
        lacks: ["case", "owes", "whyChain"],
        standing: { judgement: "established" },
      },
    ]);
  });

  it("lists a carried debt by its place with its standing", () => {
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");

    const records: readonly PlacedRecord[] = [
      {
        place: { file: debtFile.value, index: 0 },
        record: {
          kind: "debt",
          symptom: { ruleSet: "hone", name: "claimed-type" },
          reach: { reaches: "whole-symptom" },
          file: schemasFile.value,
          holding: {
            held: "carried",
            entry: {},
            lacks: [],
            standing: { judgement: "unjudged", cause: "base-not-measured" },
          },
        },
      },
    ];

    const listing = carriedListingOf({ records });

    expect(listing).toEqual([
      {
        place: { file: debtFile.value, index: 0 },
        lacks: [],
        standing: { judgement: "unjudged", cause: "base-not-measured" },
      },
    ]);
  });

  it("lists no stated record and no dependency record", () => {
    const claimedTypeFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(claimedTypeFile.outcome === "ok");
    const schemasFile = createRepoPath("src/adapters/schemas.ts");
    assert(schemasFile.outcome === "ok");
    const dependencyRecordsFile = createRepoPath("hone-records/dependency-records.json");
    assert(dependencyRecordsFile.outcome === "ok");

    const records: readonly PlacedRecord[] = [
      {
        place: { file: claimedTypeFile.value, index: 0 },
        record: {
          kind: "debt",
          symptom: { ruleSet: "hone", name: "claimed-type" },
          reach: { reaches: "whole-symptom" },
          file: schemasFile.value,
          holding: { held: "stated" },
        },
      },
      {
        place: { file: dependencyRecordsFile.value, index: 0 },
        record: {
          kind: "dependency-record",
          dependency: "zod",
          nativeWay: "hand-written parsing",
          whyNotEnough: "Each adapter would repeat its checks.",
        },
      },
    ];

    const listing = carriedListingOf({ records });

    expect(listing).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";

import type { CheckAddress, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { WhyChain } from "../why-chain.ts";
import type { AuthorisedLocation, PlacedRecord } from "./hone-record.ts";
import { carriedListingOf, catalogueNotesOf } from "./record-listings.ts";

describe("catalogueNotesOf", () => {
  it("notes nothing for a stated location whose check and case are the catalogue's", () => {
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
      file: repoPathOf("src/adapters/schemas.ts"),
      holding: {
        binding: { binds: "check-and-file" },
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
      file: repoPathOf("src/adapters/schemas.ts"),
      holding: {
        binding: { binds: "check-and-file" },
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
    const claimedType: SymptomAddress = { ruleSet: "hone", name: "claimed-type" };
    const castCheck: CheckAddress = { name: "cast-expressions", symptom: claimedType };
    const authorisedFile = repoPathOf("hone-records/authorised-locations/claimed-type.json");
    const records: readonly PlacedRecord[] = [
      {
        place: { file: authorisedFile, index: 0 },
        record: {
          kind: "authorised-location",
          symptom: claimedType,
          reach: { reaches: "one-check", check: castCheck },
          file: repoPathOf("src/adapters/schemas.ts"),
          holding: {
            binding: { binds: "check-and-file" },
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
        place: { file: authorisedFile, index: 0 },
        lacks: ["case", "owes", "whyChain"],
        standing: { judgement: "established" },
      },
    ]);
  });

  it("lists a carried debt by its place with its standing", () => {
    const debtFile = repoPathOf("hone-records/debt/claimed-type.json");
    const records: readonly PlacedRecord[] = [
      {
        place: { file: debtFile, index: 0 },
        record: {
          kind: "debt",
          symptom: { ruleSet: "hone", name: "claimed-type" },
          reach: { reaches: "whole-symptom" },
          file: repoPathOf("src/adapters/schemas.ts"),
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
        place: { file: debtFile, index: 0 },
        lacks: [],
        standing: { judgement: "unjudged", cause: "base-not-measured" },
      },
    ]);
  });

  it("lists no stated record and no dependency record", () => {
    const records: readonly PlacedRecord[] = [
      {
        place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
        record: {
          kind: "debt",
          symptom: { ruleSet: "hone", name: "claimed-type" },
          reach: { reaches: "whole-symptom" },
          file: repoPathOf("src/adapters/schemas.ts"),
          holding: { held: "stated" },
        },
      },
      {
        place: { file: repoPathOf("hone-records/dependency-records.json"), index: 0 },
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

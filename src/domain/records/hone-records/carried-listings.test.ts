import { assert, describe, expect, it } from "vitest";

import type { CheckAddress, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { mapPlacedRecordsToCarriedListings } from "./carried-listings.ts";
import type { PlacedRecord } from "./hone-record.ts";

describe("mapPlacedRecordsToCarriedListings", () => {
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

    const listing = mapPlacedRecordsToCarriedListings({ records });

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

    const listing = mapPlacedRecordsToCarriedListings({ records });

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

    const listing = mapPlacedRecordsToCarriedListings({ records });

    expect(listing).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";

import type { CheckAddress, SymptomAddress } from "../../language-layer/symptom-catalogue.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import { mapPlacedRecordsToCarriedListings } from "./carried-listings.ts";
import type { PlacedRecord } from "./hone-record.ts";

describe("mapPlacedRecordsToCarriedListings", () => {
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

    const listing = mapPlacedRecordsToCarriedListings({ records });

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

    const listing = mapPlacedRecordsToCarriedListings({ records });

    expect(listing).toEqual([]);
  });
});

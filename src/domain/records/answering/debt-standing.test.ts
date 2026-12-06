import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import {
  mapAnsweredToObservedDebt,
  mapRecordsToDebtStanding,
  mapRecordToDebtStanding,
} from "./debt-standing.ts";

const CARRIED_UNJUDGED_LOCATION: PlacedRecord = {
  place: { file: repoPathOf("hone-records/authorised-locations/claimed-type.json"), index: 0 },
  record: {
    kind: "authorised-location",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    reach: { reaches: "unknown-check", check: "cast-expressions" },
    file: repoPathOf("src/adapters/stripe-webhook.ts"),
    holding: {
      held: "carried",
      binding: { "outside-party": { kind: "package", dependency: "stripe" } },
      entry: { kind: "authorised-location" },
      lacks: ["case", "owes", "whyChain"],
      standing: { judgement: "unjudged", cause: "base-not-measured" },
    },
  },
};

const CARRIED_ESTABLISHED_LOCATION: PlacedRecord = {
  place: { file: repoPathOf("hone-records/authorised-locations/claimed-type.json"), index: 1 },
  record: {
    kind: "authorised-location",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    reach: { reaches: "unknown-check", check: "cast-expressions" },
    file: repoPathOf("src/adapters/stripe-webhook.ts"),
    holding: {
      held: "carried",
      binding: { "outside-party": { kind: "package", dependency: "stripe" } },
      entry: { kind: "authorised-location" },
      lacks: [],
      standing: { judgement: "established" },
    },
  },
};

const HELD_DEBT: PlacedRecord = {
  place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
  record: {
    kind: "debt",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    reach: { reaches: "whole-symptom" },
    file: repoPathOf("src/adapters/stripe-webhook.ts"),
    holding: { held: "stated" },
  },
};

describe("mapRecordToDebtStanding", () => {
  it.each([
    {
      name: "a carried, unjudged authorised location",
      placed: CARRIED_UNJUDGED_LOCATION,
      standing: "answers-beside-debt",
    },
    {
      name: "a carried, established authorised location",
      placed: CARRIED_ESTABLISHED_LOCATION,
      standing: "answers-in-debts-place",
    },
    { name: "debt", placed: HELD_DEBT, standing: "answers-beside-debt" },
  ])("places $name", ({ placed, standing }) => {
    const placedStanding = mapRecordToDebtStanding({ record: placed.record });

    expect(placedStanding).toBe(standing);
  });
});

describe("mapRecordsToDebtStanding", () => {
  it.each([
    { name: "no records", records: [], standing: "answers-beside-debt" },
    {
      name: "records that all answer beside debt",
      records: [CARRIED_UNJUDGED_LOCATION, HELD_DEBT],
      standing: "answers-beside-debt",
    },
    {
      name: "records with one answering in debt's place",
      records: [CARRIED_UNJUDGED_LOCATION, CARRIED_ESTABLISHED_LOCATION, HELD_DEBT],
      standing: "answers-in-debts-place",
    },
  ])("places $name", ({ records, standing }) => {
    const setStanding = mapRecordsToDebtStanding({ records });

    expect(setStanding).toBe(standing);
  });
});

describe("mapAnsweredToObservedDebt", () => {
  it("keeps the answered findings with no answerer in debt's place, a debt record among them included", () => {
    const answered = [
      { finding: "beside-only", by: [CARRIED_UNJUDGED_LOCATION] },
      { finding: "beside-and-debt", by: [CARRIED_UNJUDGED_LOCATION, HELD_DEBT] },
      { finding: "in-debts-place", by: [CARRIED_ESTABLISHED_LOCATION] },
      { finding: "in-place-and-debt", by: [CARRIED_ESTABLISHED_LOCATION, HELD_DEBT] },
    ];

    const observed = mapAnsweredToObservedDebt({ answered });

    expect(observed).toEqual([
      { finding: "beside-only", by: [CARRIED_UNJUDGED_LOCATION] },
      { finding: "beside-and-debt", by: [CARRIED_UNJUDGED_LOCATION, HELD_DEBT] },
    ]);
  });
});

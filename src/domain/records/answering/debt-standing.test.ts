import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import type { PlacedRecord, AuthorisedLocation, Debt } from "../hone-records/hone-record.ts";
import {
  mapAnsweredToObservedDebt,
  mapRecordsToDebtStanding,
  mapRecordToDebtStanding,
} from "./debt-standing.ts";

const LOCATIONS_FILE = "hone-records/authorised-locations/claimed-type.json";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const WEBHOOK_FILE = "src/adapters/stripe-webhook.ts";

const CARRIED_UNJUDGED_LOCATION = {
  kind: "authorised-location",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: { reaches: "unknown-check", check: "cast-expressions" },
  holding: {
    held: "carried",
    binding: { "outside-party": { kind: "package", dependency: "stripe" } },
    entry: { kind: "authorised-location" },
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const CARRIED_ESTABLISHED_LOCATION = {
  kind: "authorised-location",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: { reaches: "unknown-check", check: "cast-expressions" },
  holding: {
    held: "carried",
    binding: { "outside-party": { kind: "package", dependency: "stripe" } },
    entry: { kind: "authorised-location" },
    lacks: [],
    standing: { judgement: "established" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const HELD_DEBT = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: { reaches: "whole-symptom" },
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

describe("mapRecordToDebtStanding", () => {
  it.each([
    {
      name: "a carried, unjudged authorised location",
      record: CARRIED_UNJUDGED_LOCATION,
      standing: "answers-beside-debt",
    },
    {
      name: "a carried, established authorised location",
      record: CARRIED_ESTABLISHED_LOCATION,
      standing: "answers-in-debts-place",
    },
    { name: "debt", record: HELD_DEBT, standing: "answers-beside-debt" },
  ])("places $name", ({ record, standing }) => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");

    const placedStanding = mapRecordToDebtStanding({
      record: { ...record, file: webhookFile.value },
    });

    expect(placedStanding).toBe(standing);
  });
});

describe("mapRecordToDebtStanding, a dependency record", () => {
  it("places it in debt's place, since it answers a finding as a correct use", () => {
    const placedStanding = mapRecordToDebtStanding({
      record: {
        kind: "dependency-record",
        dependency: "zod",
        nativeWay: "hand-written parsing",
        whyNotEnough: "Each adapter would repeat its checks.",
      },
    });

    expect(placedStanding).toBe("answers-in-debts-place");
  });
});

describe("mapRecordsToDebtStanding", () => {
  it("places no records", () => {
    const setStanding = mapRecordsToDebtStanding({ records: [] });

    expect(setStanding).toBe("answers-beside-debt");
  });

  it("places records that all answer beside debt", () => {
    const locationsFile = createRepoPath(LOCATIONS_FILE);
    assert(locationsFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const carriedUnjudgedLocation: PlacedRecord = {
      place: { file: locationsFile.value, index: 0 },
      record: { ...CARRIED_UNJUDGED_LOCATION, file: webhookFile.value },
    };
    const heldDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...HELD_DEBT, file: webhookFile.value },
    };

    const setStanding = mapRecordsToDebtStanding({ records: [carriedUnjudgedLocation, heldDebt] });

    expect(setStanding).toBe("answers-beside-debt");
  });

  it("places records with one answering in debt's place", () => {
    const locationsFile = createRepoPath(LOCATIONS_FILE);
    assert(locationsFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const carriedUnjudgedLocation: PlacedRecord = {
      place: { file: locationsFile.value, index: 0 },
      record: { ...CARRIED_UNJUDGED_LOCATION, file: webhookFile.value },
    };
    const heldDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...HELD_DEBT, file: webhookFile.value },
    };
    const carriedEstablishedLocation: PlacedRecord = {
      place: { file: locationsFile.value, index: 1 },
      record: { ...CARRIED_ESTABLISHED_LOCATION, file: webhookFile.value },
    };

    const setStanding = mapRecordsToDebtStanding({
      records: [carriedUnjudgedLocation, carriedEstablishedLocation, heldDebt],
    });

    expect(setStanding).toBe("answers-in-debts-place");
  });
});

describe("mapAnsweredToObservedDebt", () => {
  it("keeps the answered findings with no answerer in debt's place, a debt record among them included", () => {
    const claimedTypeFile = createRepoPath(LOCATIONS_FILE);
    assert(claimedTypeFile.outcome === "ok");
    const stripeWebhookFile = createRepoPath(WEBHOOK_FILE);
    assert(stripeWebhookFile.outcome === "ok");
    const debtClaimedTypeFile = createRepoPath(DEBT_FILE);
    assert(debtClaimedTypeFile.outcome === "ok");
    const carriedUnjudgedLocation: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 0 },
      record: { ...CARRIED_UNJUDGED_LOCATION, file: stripeWebhookFile.value },
    };
    const heldDebt: PlacedRecord = {
      place: { file: debtClaimedTypeFile.value, index: 0 },
      record: { ...HELD_DEBT, file: stripeWebhookFile.value },
    };
    const carriedEstablishedLocation: PlacedRecord = {
      place: { file: claimedTypeFile.value, index: 1 },
      record: { ...CARRIED_ESTABLISHED_LOCATION, file: stripeWebhookFile.value },
    };
    const answered = [
      { finding: "beside-only", by: [carriedUnjudgedLocation] },
      { finding: "beside-and-debt", by: [carriedUnjudgedLocation, heldDebt] },
      { finding: "in-debts-place", by: [carriedEstablishedLocation] },
      { finding: "in-place-and-debt", by: [carriedEstablishedLocation, heldDebt] },
    ];

    const observed = mapAnsweredToObservedDebt({ answered });

    expect(observed).toEqual([
      { finding: "beside-only", by: [carriedUnjudgedLocation] },
      { finding: "beside-and-debt", by: [carriedUnjudgedLocation, heldDebt] },
    ]);
  });
});

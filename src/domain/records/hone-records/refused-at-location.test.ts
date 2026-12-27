import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../repository/repo-paths.ts";
import type { RefusedRecord } from "./hone-record.ts";
import { mapRefusedToThoseAt } from "./refused-at-location.ts";

const LOCATIONS = "hone-records/authorised-locations";

const FILES = {
  file: `${LOCATIONS}/outside-party-imported.json`,
  source: "src/a.ts",
  other: "src/c.ts",
  otherSymptom: `${LOCATIONS}/loop-keyword.json`,
  otherRuleSet: "hone-records/team/authorised-locations/outside-party-imported.json",
} as const;

const ANSWERS = {
  reaches: "one-check",
  symptom: "outside-party-imported",
  check: "party-imports",
} as const;

const GIVEN = {
  answers: ANSWERS,
  outsideParty: "zod",
  targetType: "Order",
  flaggedNames: ["first", "last"],
  pattern: "^a",
} as const;

const WHOLE = { reaches: "whole-symptom", symptom: "outside-party-imported" } as const;

const REFUSALS: RefusedRecord["refusals"] = [
  { kind: "form-refused", faults: [{ kind: "root-cause-missing" }] },
];

describe("the refused records that may be the one at a location", () => {
  it.each([
    { stating: "all the given record states", stated: {} },
    { stating: "its flagged names in another order", stated: { flaggedNames: ["last", "first"] } },
    { stating: "the symptom without its check", stated: { answers: WHOLE } },
    { stating: "no outside party that can be read", stated: { outsideParty: undefined } },
    { stating: "no target type that can be read", stated: { targetType: undefined } },
    { stating: "no flagged names that can be read", stated: { flaggedNames: undefined } },
    { stating: "no pattern that can be read", stated: { pattern: undefined } },
  ])("keeps one stating $stating", ({ stated }) => {
    assert(areRepoPaths(FILES));
    const { file, source } = FILES;
    const refused: RefusedRecord = {
      place: { file, index: 2 },
      refusals: REFUSALS,
      stated: { ...GIVEN, file: source, ...stated },
    };

    const kept = mapRefusedToThoseAt({
      refused: [refused],
      given: { file, stated: { ...GIVEN, file: source } },
    });

    expect(kept).toEqual([refused]);
  });

  it.each([
    { lacking: "an outside party", given: { outsideParty: undefined } },
    { lacking: "a target type", given: { targetType: undefined } },
    { lacking: "flagged names", given: { flaggedNames: undefined } },
    { lacking: "a pattern", given: { pattern: undefined } },
  ])("keeps one stating $lacking when none is given", ({ given }) => {
    assert(areRepoPaths(FILES));
    const { file, source } = FILES;
    const refused: RefusedRecord = {
      place: { file, index: 2 },
      refusals: REFUSALS,
      stated: { ...GIVEN, file: source },
    };

    const kept = mapRefusedToThoseAt({
      refused: [refused],
      given: { file, stated: { ...GIVEN, file: source, ...given } },
    });

    expect(kept).toEqual([refused]);
  });

  it.each([
    { stating: "another symptom", stated: { answers: { ...ANSWERS, symptom: "loop-keyword" } } },
    { stating: "another check", stated: { answers: { ...ANSWERS, check: "party-calls" } } },
    { stating: "another outside party", stated: { outsideParty: "levn" } },
    { stating: "another target type", stated: { targetType: "Invoice" } },
    { stating: "one flagged name fewer", stated: { flaggedNames: ["first"] } },
    { stating: "another pattern", stated: { pattern: "^b" } },
  ])("leaves out one stating $stating", ({ stated }) => {
    assert(areRepoPaths(FILES));
    const { file, source } = FILES;
    const refused: RefusedRecord = {
      place: { file, index: 2 },
      refusals: REFUSALS,
      stated: { ...GIVEN, file: source, ...stated },
    };

    const kept = mapRefusedToThoseAt({
      refused: [refused],
      given: { file, stated: { ...GIVEN, file: source } },
    });

    expect(kept).toEqual([]);
  });

  it("leaves out one stating another file, and keeps one whose file can't be read", () => {
    assert(areRepoPaths(FILES));
    const { file, source, other } = FILES;
    const elsewhere: RefusedRecord = {
      place: { file, index: 1 },
      refusals: REFUSALS,
      stated: { ...GIVEN, file: other },
    };
    const unread: RefusedRecord = { place: { file, index: 2 }, refusals: REFUSALS, stated: GIVEN };

    const kept = mapRefusedToThoseAt({
      refused: [elsewhere, unread],
      given: { file, stated: { ...GIVEN, file: source } },
    });

    expect(kept).toEqual([unread]);
  });

  it("keeps one misplaced in another symptom's file, and leaves out another rule set's", () => {
    assert(areRepoPaths(FILES));
    const { file, source, otherSymptom, otherRuleSet } = FILES;
    const stated = { ...GIVEN, file: source };
    const misplaced: RefusedRecord = {
      place: { file: otherSymptom, index: 0 },
      refusals: REFUSALS,
      stated,
    };
    const teams: RefusedRecord = {
      place: { file: otherRuleSet, index: 0 },
      refusals: REFUSALS,
      stated,
    };

    const kept = mapRefusedToThoseAt({ refused: [misplaced, teams], given: { file, stated } });

    expect(kept).toEqual([misplaced]);
  });

  it("takes the symptom from the records file when the record's own can't be read", () => {
    assert(areRepoPaths(FILES));
    const { file, source, otherSymptom } = FILES;
    const here: RefusedRecord = {
      place: { file, index: 0 },
      refusals: REFUSALS,
      stated: { file: source },
    };
    const there: RefusedRecord = {
      place: { file: otherSymptom, index: 0 },
      refusals: REFUSALS,
      stated: { file: source },
    };

    const kept = mapRefusedToThoseAt({
      refused: [here, there],
      given: { file, stated: { ...GIVEN, file: source } },
    });

    expect(kept).toEqual([here]);
  });

  it("leaves out a refused record with nothing stated, such as a duplicate", () => {
    assert(areRepoPaths(FILES));
    const { file, source } = FILES;
    const duplicate: RefusedRecord = {
      place: { file, index: 1 },
      refusals: [{ kind: "duplicate", of: { file, index: 0 } }],
    };

    const kept = mapRefusedToThoseAt({
      refused: [duplicate],
      given: { file, stated: { ...GIVEN, file: source } },
    });

    expect(kept).toEqual([]);
  });
});

import { assert, describe, expect, it } from "vitest";

import type { CheckAddress, Symptom } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { answeredFilesOf } from "./answered-files.ts";

const CLAIMED_TYPE: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "claimed-type",
  title: "Claimed type",
  seen: "a value is given a type it was not checked for",
  mayIndicate: [],
  breachUsuallySits: "at the boundary",
  recipes: [],
  correctUses: [],
};

const CAST_CHECK: CheckAddress = { name: "cast-expressions", symptom: CLAIMED_TYPE };

const DEBT_RECORDS_FILE = "hone-records/debt/claimed-type.json";

const FILE_A = "src/a.ts";

const FILE_B = "src/b.ts";

const createPlacedRecord = (request: {
  readonly recordsFile: RepoPath;
  readonly record: PlacedRecord["record"];
  readonly index: number;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: request.index },
  record: request.record,
});

describe("answeredFilesOf", () => {
  it("names the symptom for debt on the whole symptom and the check too for debt on one check", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath(FILE_B);
    assert(fileB.outcome === "ok");

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile.value,
          index: 0,
          record: {
            kind: "debt",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "whole-symptom" },
            file: fileA.value,
            holding: { held: "stated" },
          },
        }),
        createPlacedRecord({
          recordsFile: debtRecordsFile.value,
          index: 1,
          record: {
            kind: "debt",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "one-check", check: CAST_CHECK },
            file: fileB.value,
            holding: { held: "stated" },
          },
        }),
      ],
    });

    expect(answered).toEqual([
      { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: fileA.value },
      {
        ruleSet: TOOL_RULE_SET,
        symptom: "claimed-type",
        check: "cast-expressions",
        file: fileB.value,
      },
    ]);
  });

  it("names the check for an authorised location bound to its check and file", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile.value,
          index: 0,
          record: {
            kind: "authorised-location",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "one-check", check: CAST_CHECK },
            file: fileA.value,
            holding: {
              binding: {},
              held: "carried",
              entry: {},
              lacks: [],
              standing: { judgement: "unjudged", cause: "base-not-measured" },
            },
          },
        }),
      ],
    });

    expect(answered).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        symptom: "claimed-type",
        check: "cast-expressions",
        file: fileA.value,
      },
    ]);
  });

  it("names nothing for an authorised location bound to an outside party, since the check must still run on the file's other imports", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile.value,
          index: 0,
          record: {
            kind: "authorised-location",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "one-check", check: CAST_CHECK },
            file: fileA.value,
            holding: {
              binding: { "outside-party": { kind: "package", dependency: "zod" } },
              held: "carried",
              entry: {},
              lacks: [],
              standing: { judgement: "unjudged", cause: "base-not-measured" },
            },
          },
        }),
      ],
    });

    expect(answered).toEqual([]);
  });

  it("names nothing for an authorised location bound to a target type, since the check must still run on the file's other casts", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile.value,
          index: 0,
          record: {
            kind: "authorised-location",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "one-check", check: CAST_CHECK },
            file: fileA.value,
            holding: {
              binding: { "target-type": "RowShape" },
              held: "carried",
              entry: {},
              lacks: [],
              standing: { judgement: "unjudged", cause: "base-not-measured" },
            },
          },
        }),
      ],
    });

    expect(answered).toEqual([]);
  });
  it("names a team symptom's file with the team's rule set", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");
    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const acme = { name: name.value };

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile.value,
          index: 0,
          record: {
            kind: "debt",
            symptom: { ...CLAIMED_TYPE, ruleSet: acme },
            reach: { reaches: "whole-symptom" },
            file: fileA.value,
            holding: { held: "stated" },
          },
        }),
      ],
    });

    expect(answered).toEqual([{ ruleSet: acme, symptom: "claimed-type", file: fileA.value }]);
  });

  it("names nothing for an authorised location whose check its symptom does not have, since it answers nothing", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile.value,
          index: 0,
          record: {
            kind: "authorised-location",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "unknown-check", check: "no-such-check" },
            file: fileA.value,
            holding: {
              binding: {},
              held: "carried",
              entry: {},
              lacks: [],
              standing: { judgement: "unjudged", cause: "base-not-measured" },
            },
          },
        }),
      ],
    });

    expect(answered).toEqual([]);
  });

  it("names nothing for a deviation, which answers by recipe rather than by symptom", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile.value,
          index: 0,
          record: {
            kind: "deviation",
            recipe: { ruleSet: "hone", name: "assert-to-narrow" },
            file: fileA.value,
            reasonFails: "The parser proves the shape.",
            evidence: "Line 12.",
            ruleHolds: "The cast sits behind the parse.",
          },
        }),
      ],
    });

    expect(answered).toEqual([]);
  });

  it("names nothing for a record that answers by dependency rather than by file and symptom", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile.value,
          index: 0,
          record: {
            kind: "dependency-record",
            dependency: "zod",
            nativeWay: "parsing",
            whyNotEnough: "Repeated.",
          },
        }),
      ],
    });

    expect(answered).toEqual([]);
  });
});

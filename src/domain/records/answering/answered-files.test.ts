import { assert, describe, expect, it } from "vitest";

import type { Check, Symptom } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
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

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  clause: {
    ruleSet: TOOL_RULE_SET,
    discipline: disciplineIdOf("CD-1"),
    clause: clauseIdOf("explicit-any"),
  },
  engines: [{ name: "eslint" }],
  forms: [],
  findingSpecifics: [],
};

const FILE_A = "src/a.ts";

const FILE_B = "src/b.ts";

const DEBT_RECORDS_FILE = "hone-records/debt/claimed-type.json";

const placed = (request: {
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

    const answeredFiles = answeredFilesOf({
      records: [
        placed({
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
        placed({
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

    expect(answeredFiles).toEqual([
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

    const answeredFiles = answeredFilesOf({
      records: [
        placed({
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

    expect(answeredFiles).toEqual([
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
        placed({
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
        placed({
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

    const acme = { name: ruleSetNameOf("acme") };
    const answeredFiles = answeredFilesOf({
      records: [
        placed({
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

    expect(answeredFiles).toEqual([{ ruleSet: acme, symptom: "claimed-type", file: fileA.value }]);
  });

  it("names nothing for an authorised location whose check its symptom does not have, since it answers nothing", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const fileA = createRepoPath(FILE_A);
    assert(fileA.outcome === "ok");

    const answeredFiles = answeredFilesOf({
      records: [
        placed({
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

    expect(answeredFiles).toEqual([]);
  });

  it("names nothing for a record that answers by dependency rather than by file and symptom", () => {
    const debtRecordsFile = createRepoPath(DEBT_RECORDS_FILE);
    assert(debtRecordsFile.outcome === "ok");
    const answeredFiles = answeredFilesOf({
      records: [
        placed({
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

    expect(answeredFiles).toEqual([]);
  });
});

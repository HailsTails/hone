import { assert, describe, expect, it } from "vitest";

import type { Check, Symptom } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
import { everyOk } from "../../settings/every-ok.ts";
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
    const roots = everyOk({
      entries: [DEBT_RECORDS_FILE, FILE_A, FILE_B] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [debtRecordsFile, fileA, fileB] = roots.value;

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile,
          index: 0,
          record: {
            kind: "debt",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "whole-symptom" },
            file: fileA,
            holding: { held: "stated" },
          },
        }),
        createPlacedRecord({
          recordsFile: debtRecordsFile,
          index: 1,
          record: {
            kind: "debt",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "one-check", check: CAST_CHECK },
            file: fileB,
            holding: { held: "stated" },
          },
        }),
      ],
    });

    expect(answered).toEqual([
      { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: fileA },
      { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", check: "cast-expressions", file: fileB },
    ]);
  });

  it("names the check for an authorised location bound to its check and file", () => {
    const roots = everyOk({
      entries: [DEBT_RECORDS_FILE, FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [debtRecordsFile, fileA] = roots.value;

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile,
          index: 0,
          record: {
            kind: "authorised-location",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "one-check", check: CAST_CHECK },
            file: fileA,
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
        file: fileA,
      },
    ]);
  });

  it("names nothing for an authorised location bound to an outside party, since the check must still run on the file's other imports", () => {
    const roots = everyOk({
      entries: [DEBT_RECORDS_FILE, FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [debtRecordsFile, fileA] = roots.value;

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile,
          index: 0,
          record: {
            kind: "authorised-location",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "one-check", check: CAST_CHECK },
            file: fileA,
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
    const roots = everyOk({
      entries: [DEBT_RECORDS_FILE, FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [debtRecordsFile, fileA] = roots.value;

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile,
          index: 0,
          record: {
            kind: "authorised-location",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "one-check", check: CAST_CHECK },
            file: fileA,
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
    const roots = everyOk({
      entries: [DEBT_RECORDS_FILE, FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [debtRecordsFile, fileA] = roots.value;
    const acme = { name: ruleSetNameOf("acme") };

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile,
          index: 0,
          record: {
            kind: "debt",
            symptom: { ...CLAIMED_TYPE, ruleSet: acme },
            reach: { reaches: "whole-symptom" },
            file: fileA,
            holding: { held: "stated" },
          },
        }),
      ],
    });

    expect(answered).toEqual([{ ruleSet: acme, symptom: "claimed-type", file: fileA }]);
  });

  it("names nothing for an authorised location whose check its symptom does not have, since it answers nothing", () => {
    const roots = everyOk({
      entries: [DEBT_RECORDS_FILE, FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [debtRecordsFile, fileA] = roots.value;

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile,
          index: 0,
          record: {
            kind: "authorised-location",
            symptom: CLAIMED_TYPE,
            reach: { reaches: "unknown-check", check: "no-such-check" },
            file: fileA,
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
    const roots = everyOk({
      entries: [DEBT_RECORDS_FILE, FILE_A] as const,
      resolve: createRepoPath,
    });
    assert(roots.outcome === "ok");
    const [debtRecordsFile, fileA] = roots.value;

    const answered = answeredFilesOf({
      records: [
        createPlacedRecord({
          recordsFile: debtRecordsFile,
          index: 0,
          record: {
            kind: "deviation",
            recipe: {
              ruleSet: TOOL_RULE_SET,
              name: "assert-to-narrow",
              title: "Assert to narrow",
              standing: "accepted",
              reason: { text: "it narrows the type", standing: "accepted" },
            },
            file: fileA,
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

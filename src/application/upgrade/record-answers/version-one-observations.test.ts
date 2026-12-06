import { assert, describe, expect, it } from "vitest";

import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { Check, SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { ruleSetNameOf } from "../../../domain/rule-set/rule-set-name-of.ts";
import {
  versionOneAnsweredFilesOf,
  versionOneNamesOf,
  versionOneObservationsOf,
} from "./version-one-observations.ts";

const PATH = "src/sample.test.ts";
const CLAUSE: ClauseAddress = {
  ruleSet: "hone",
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};
const CHECK: CheckAddressText = "rebinding#test-body";
const WALKER: EngineId = "walker";
const NAMES = new Map([[WALKER, new Map([[CHECK, CLAUSE]])]]);

describe("versionOneObservationsOf", () => {
  it("restores a clause finding and the version one reach of an inline exception", () => {
    const path = createRepoPath(PATH);
    assert(path.outcome === "ok");

    const versionOneObservations = versionOneObservationsOf({
      names: NAMES,
      runs: [
        {
          mechanism: "walker",
          hits: [
            {
              check: CHECK,
              file: path.value,
              anchor: { line: 2, column: 0 },
              snippet: "let sample = 1",
            },
          ],
          nativeExceptions: [
            {
              kind: "inline-disable",
              check: CHECK,
              file: path.value,
              line: 1,
              text: "// @ts-ignore",
              reach: "one-check",
            },
          ],
          coverableKinds: [],
        },
      ],
    });

    expect(versionOneObservations).toEqual({
      outcome: "ok",
      value: {
        findings: [
          {
            clause: CLAUSE,
            mechanism: "walker",
            file: path.value,
            anchor: { line: 2, column: 0 },
            snippet: "let sample = 1",
          },
        ],
        runs: [
          {
            mechanism: "walker",
            nativeExceptions: [
              {
                kind: "inline-disable",
                clause: CLAUSE,
                file: path.value,
                line: 1,
                text: "// @ts-ignore",
                reach: "one-clause",
              },
            ],
            coverableKinds: [],
          },
        ],
      },
    });
  });

  it("refuses an observation whose check has no selected clause on the reporting engine", () => {
    const path = createRepoPath(PATH);
    assert(path.outcome === "ok");

    const versionOneObservations = versionOneObservationsOf({
      names: NAMES,
      runs: [
        {
          mechanism: "eslint",
          hits: [
            {
              check: CHECK,
              file: path.value,
              anchor: { line: 2, column: 0 },
              snippet: "let sample = 1",
            },
          ],
          nativeExceptions: [],
          coverableKinds: [],
        },
      ],
    });

    expect(versionOneObservations).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-run-failed",
        detail: "eslint reported rebinding#test-body without a selected version one clause",
      },
    });
  });
});

describe("versionOneAnsweredFilesOf", () => {
  it("answers a carve-out's file with each check of its clause, owned by the clause's rule set", () => {
    const path = createRepoPath(PATH);
    assert(path.outcome === "ok");

    const teamClause: ClauseAddress = { ...CLAUSE, ruleSet: { name: ruleSetNameOf("acme") } };
    const versionOneAnsweredFiles = versionOneAnsweredFilesOf({
      names: new Map([[WALKER, new Map([[CHECK, teamClause]])]]),
      records: [
        { kind: "file-carve-out", clause: teamClause, mechanism: WALKER, file: path.value },
      ],
    });

    expect(versionOneAnsweredFiles).toEqual([
      { ruleSet: { name: "acme" }, symptom: "rebinding", check: "test-body", file: path.value },
    ]);
  });
});

const LOOPS_CLAUSE: ClauseAddress = {
  ruleSet: "hone",
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const REBINDING_TEST_BODY: Check = {
  name: "test-body",
  symptom: { ruleSet: "hone", name: "rebinding" },
  page: "rebinding/test-body.md",
  clause: CLAUSE,
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
};

const NAMING_CATALOGUE: SymptomCatalogue = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  clauses: [],
  checks: [REBINDING_TEST_BODY],
  namedBans: [],
};

describe("versionOneNamesOf", () => {
  it("names each selected clause's checks on the engine that runs it", () => {
    const selected = [{ address: CLAUSE, mechanism: WALKER, exceptions: "allowed" as const }];

    const names = versionOneNamesOf({
      selected,
      catalogues: [{ ruleSet: "hone", catalogue: NAMING_CATALOGUE }],
    });

    expect(names).toEqual({ outcome: "ok", value: NAMES });
  });

  it("refuses a selected clause that maps to no check", () => {
    const selected = [{ address: LOOPS_CLAUSE, mechanism: WALKER, exceptions: "allowed" as const }];

    const names = versionOneNamesOf({
      selected,
      catalogues: [{ ruleSet: "hone", catalogue: NAMING_CATALOGUE }],
    });

    expect(names).toEqual({
      outcome: "failed",
      error: { kind: "version-one-run-failed", detail: "CD-15#loops maps to no check" },
    });
  });

  it("refuses a check name two selected clauses give on one engine", () => {
    const selected = [
      { address: CLAUSE, mechanism: WALKER, exceptions: "allowed" as const },
      { address: LOOPS_CLAUSE, mechanism: WALKER, exceptions: "allowed" as const },
    ];
    const catalogue: SymptomCatalogue = {
      ...NAMING_CATALOGUE,
      checks: [REBINDING_TEST_BODY, { ...REBINDING_TEST_BODY, clause: LOOPS_CLAUSE }],
    };

    const names = versionOneNamesOf({ selected, catalogues: [{ ruleSet: "hone", catalogue }] });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-run-failed",
        detail: "rebinding#test-body maps to more than one selected clause on walker",
      },
    });
  });
});

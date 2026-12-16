import { assert, describe, expect, it } from "vitest";

import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { UpgradeCatalogue } from "../../../domain/records/upgrade/version-one-clauses.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import {
  versionOneAnsweredFilesOf,
  createVersionOneNames,
  versionOneObservationsOf,
} from "./version-one-observations.ts";

const CHECK: CheckAddressText = "rebinding#test-body";
const WALKER: EngineId = "walker";
const NAMES_ADDRESSES = ["CD-27#test-body-logic", "CD-15#loops"] as const;

const createNames = (request: { readonly testBody: ClauseAddress }) =>
  new Map([[WALKER, new Map([[CHECK, request.testBody]])]]);

describe("versionOneObservationsOf", () => {
  it("restores a clause finding and the version one reach of an inline exception", () => {
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const path = createRepoPath("src/sample.test.ts");
    assert(path.outcome === "ok");

    const observed = versionOneObservationsOf({
      names: createNames({ testBody: testBody.value }),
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
              extent: "lines",
            },
          ],
          coverableKinds: [],
        },
      ],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        findings: [
          {
            clause: testBody.value,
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
                clause: testBody.value,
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
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const path = createRepoPath("src/sample.test.ts");
    assert(path.outcome === "ok");

    const observed = versionOneObservationsOf({
      names: createNames({ testBody: testBody.value }),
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

    expect(observed).toEqual({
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
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const path = createRepoPath("src/sample.test.ts");
    assert(path.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const teamClause: ClauseAddress = { ...testBody.value, ruleSet: { name: acme.value } };

    const answered = versionOneAnsweredFilesOf({
      names: new Map([[WALKER, new Map([[CHECK, teamClause]])]]),
      records: [
        { kind: "file-carve-out", clause: teamClause, mechanism: WALKER, file: path.value },
      ],
    });

    expect(answered).toEqual([
      { ruleSet: { name: "acme" }, symptom: "rebinding", check: "test-body", file: path.value },
    ]);
  });
});

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: { ruleSet: "hone", name: "rebinding" },
  page: "rebinding/test-body.md",
  engines: [{ name: "walker" }],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createNamingCatalogue = (request: { readonly testBody: ClauseAddress }): UpgradeCatalogue => {
  const testBodyCheck: Check = { ...REBINDING_TEST_BODY, clause: request.testBody };
  return {
    ruleSet: "hone",
    catalogue: {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [],
      clauses: [],
      checks: [testBodyCheck],
      namedBans: [],
    },
    versionOneClauses: [
      {
        clause: request.testBody,
        sight: { kind: "sees-no-symptom" },
        checks: [testBodyCheck],
      },
    ],
  };
};

describe("createVersionOneNames", () => {
  it("names each selected clause's checks on the engine that runs it", () => {
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const selected = [
      { address: testBody.value, mechanism: WALKER, exceptions: "allowed" as const },
    ];
    const upgradeCatalogue = createNamingCatalogue({ testBody: testBody.value });
    const expected = createNames({ testBody: testBody.value });

    const names = createVersionOneNames({ selected, catalogues: [upgradeCatalogue] });

    expect(names).toEqual({ outcome: "ok", value: expected });
  });

  it("refuses a selected clause that maps to no check", () => {
    const addresses = everyOk({ entries: NAMES_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [testBody, loops] = addresses.value;
    const selected = [{ address: loops, mechanism: WALKER, exceptions: "allowed" as const }];
    const upgradeCatalogue = createNamingCatalogue({ testBody });

    const names = createVersionOneNames({ selected, catalogues: [upgradeCatalogue] });

    expect(names).toEqual({
      outcome: "failed",
      error: { kind: "version-one-run-failed", detail: "CD-15#loops maps to no check" },
    });
  });

  it.each([
    {
      name: "a repeat selected before a clause with no check, by the repeat",
      first: "testBody",
      second: "loops",
      third: "clockSources",
      detail: "rebinding#test-body maps to more than one selected clause on walker",
    },
    {
      name: "a clause with no check selected before a check name's first use, by that clause",
      first: "clockSources",
      second: "testBody",
      third: "loops",
      detail: "CD-17#clock-sources maps to no check",
    },
    {
      name: "a clause with no check selected between a check name's first use and its repeat, by that clause",
      first: "testBody",
      second: "clockSources",
      third: "loops",
      detail: "CD-17#clock-sources maps to no check",
    },
  ] as const)(
    "refuses the first refusal in selection order: $name",
    ({ first, second, third, detail }) => {
      const addresses = everyOk({
        entries: [...NAMES_ADDRESSES, "CD-17#clock-sources"] as const,
        resolve: createClauseAddress,
      });
      assert(addresses.outcome === "ok");
      const [testBody, loops, clockSources] = addresses.value;
      const clauseOf = { testBody, loops, clockSources };
      const namingCatalogue = createNamingCatalogue({ testBody });
      const loopsCheck: Check = { ...REBINDING_TEST_BODY, clause: loops };
      const catalogue: UpgradeCatalogue = {
        ...namingCatalogue,
        catalogue: {
          ...namingCatalogue.catalogue,
          checks: [...namingCatalogue.catalogue.checks, loopsCheck],
        },
        versionOneClauses: [
          ...namingCatalogue.versionOneClauses,
          { clause: loops, sight: { kind: "sees-no-symptom" }, checks: [loopsCheck] },
        ],
      };
      const clauses = [
        { address: clauseOf[first], mechanism: WALKER, exceptions: "allowed" as const },
        { address: clauseOf[second], mechanism: WALKER, exceptions: "allowed" as const },
        { address: clauseOf[third], mechanism: WALKER, exceptions: "allowed" as const },
      ];

      const names = createVersionOneNames({
        selected: clauses,
        catalogues: [catalogue],
      });

      expect(names).toEqual({
        outcome: "failed",
        error: { kind: "version-one-run-failed", detail },
      });
    },
  );

  it("refuses a check name two selected clauses give on one engine", () => {
    const addresses = everyOk({ entries: NAMES_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [testBody, loops] = addresses.value;
    const selected = [
      { address: testBody, mechanism: WALKER, exceptions: "allowed" as const },
      { address: loops, mechanism: WALKER, exceptions: "allowed" as const },
    ];
    const namingCatalogue = createNamingCatalogue({ testBody });
    const loopsCheck: Check = { ...REBINDING_TEST_BODY, clause: loops };
    const catalogue: UpgradeCatalogue = {
      ...namingCatalogue,
      catalogue: {
        ...namingCatalogue.catalogue,
        checks: [...namingCatalogue.catalogue.checks, loopsCheck],
      },
      versionOneClauses: [
        ...namingCatalogue.versionOneClauses,
        { clause: loops, sight: { kind: "sees-no-symptom" }, checks: [loopsCheck] },
      ],
    };

    const names = createVersionOneNames({ selected, catalogues: [catalogue] });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-run-failed",
        detail: "rebinding#test-body maps to more than one selected clause on walker",
      },
    });
  });
});

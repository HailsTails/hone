import { assert, describe, expect, it } from "vitest";

import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { Check } from "../../../domain/language-layer/symptom-catalogue.ts";
import {
  createVersionOneContent,
  type UpgradeCatalogue,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import {
  createMemberClauseIndex,
  readClauseEntries,
} from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import {
  mapRecordsToVersionOneAnsweredFiles,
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
        kind: "check-without-version-one-clause",
        mechanism: "eslint",
        check: "rebinding#test-body",
      },
    });
  });
});

describe("mapRecordsToVersionOneAnsweredFiles", () => {
  it("answers a carve-out's file with each check of its clause, owned by the clause's rule set", () => {
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const path = createRepoPath("src/sample.test.ts");
    assert(path.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const teamClause: ClauseAddress = { ...testBody.value, ruleSet: { name: acme.value } };

    const answered = mapRecordsToVersionOneAnsweredFiles({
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
} satisfies Check;

const createNamingCatalogue = (request: { readonly testBody: ClauseAddress }): UpgradeCatalogue => {
  return {
    ruleSet: "hone",
    catalogue: {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [],
      reviewOnlyChecks: [],
      checks: [REBINDING_TEST_BODY],
      namedBans: [],
    },
    versionOneClauses: createMemberClauseIndex({
      members: [
        {
          clause: request.testBody,
          sight: { kind: "sees-no-symptom" },
          checks: [REBINDING_TEST_BODY],
        },
      ],
    }),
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

    const names = createVersionOneNames({
      selected,
      versionOne: createVersionOneContent({ tool: upgradeCatalogue, teams: [] }),
    });

    expect(names).toEqual({ outcome: "ok", value: expected });
  });

  it("refuses a selected clause that maps to no check", () => {
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const selected = [{ address: loops.value, mechanism: WALKER, exceptions: "allowed" as const }];
    const upgradeCatalogue = createNamingCatalogue({ testBody: testBody.value });

    const names = createVersionOneNames({
      selected,
      versionOne: createVersionOneContent({ tool: upgradeCatalogue, teams: [] }),
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-names-refused",
        refusals: [{ kind: "clause-without-check", clause: loops.value }],
      },
    });
  });

  it("keeps every refusal in selection order when a repeat comes before a clause with no check", () => {
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const namingCatalogue = createNamingCatalogue({ testBody: testBody.value });
    const catalogue: UpgradeCatalogue = {
      ...namingCatalogue,
      versionOneClauses: createMemberClauseIndex({
        members: [
          ...readClauseEntries({ index: namingCatalogue.versionOneClauses }),
          {
            clause: loops.value,
            sight: { kind: "sees-no-symptom" },
            checks: [REBINDING_TEST_BODY],
          },
        ],
      }),
    };
    const clauses = [
      { address: testBody.value, mechanism: WALKER, exceptions: "allowed" as const },
      { address: loops.value, mechanism: WALKER, exceptions: "allowed" as const },
      { address: clockSources.value, mechanism: WALKER, exceptions: "allowed" as const },
    ];

    const names = createVersionOneNames({
      selected: clauses,
      versionOne: createVersionOneContent({ tool: catalogue, teams: [] }),
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-names-refused",
        refusals: [
          { kind: "check-on-several-clauses", check: "rebinding#test-body", mechanism: "walker" },
          { kind: "clause-without-check", clause: clockSources.value },
        ],
      },
    });
  });

  it.each([
    {
      name: "before a check name's first use",
      first: "clockSources",
      second: "testBody",
    },
    {
      name: "between a check name's first use and its repeat",
      first: "testBody",
      second: "clockSources",
    },
  ] as const)(
    "keeps every refusal in selection order when a clause with no check comes $name",
    ({ first, second }) => {
      const testBody = createClauseAddress("CD-27#test-body-logic");
      assert(testBody.outcome === "ok");
      const loops = createClauseAddress("CD-15#loops");
      assert(loops.outcome === "ok");
      const clockSources = createClauseAddress("CD-17#clock-sources");
      assert(clockSources.outcome === "ok");
      const clauseOf = { testBody: testBody.value, clockSources: clockSources.value };
      const namingCatalogue = createNamingCatalogue({ testBody: testBody.value });
      const catalogue: UpgradeCatalogue = {
        ...namingCatalogue,
        versionOneClauses: createMemberClauseIndex({
          members: [
            ...readClauseEntries({ index: namingCatalogue.versionOneClauses }),
            {
              clause: loops.value,
              sight: { kind: "sees-no-symptom" },
              checks: [REBINDING_TEST_BODY],
            },
          ],
        }),
      };
      const clauses = [
        { address: clauseOf[first], mechanism: WALKER, exceptions: "allowed" as const },
        { address: clauseOf[second], mechanism: WALKER, exceptions: "allowed" as const },
        { address: loops.value, mechanism: WALKER, exceptions: "allowed" as const },
      ];

      const names = createVersionOneNames({
        selected: clauses,
        versionOne: createVersionOneContent({ tool: catalogue, teams: [] }),
      });

      expect(names).toEqual({
        outcome: "failed",
        error: {
          kind: "version-one-names-refused",
          refusals: [
            { kind: "clause-without-check", clause: clockSources.value },
            { kind: "check-on-several-clauses", check: "rebinding#test-body", mechanism: "walker" },
          ],
        },
      });
    },
  );

  it("refuses a check name two selected clauses give on one engine", () => {
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const selected = [
      { address: testBody.value, mechanism: WALKER, exceptions: "allowed" as const },
      { address: loops.value, mechanism: WALKER, exceptions: "allowed" as const },
    ];
    const namingCatalogue = createNamingCatalogue({ testBody: testBody.value });
    const catalogue: UpgradeCatalogue = {
      ...namingCatalogue,
      versionOneClauses: createMemberClauseIndex({
        members: [
          ...readClauseEntries({ index: namingCatalogue.versionOneClauses }),
          {
            clause: loops.value,
            sight: { kind: "sees-no-symptom" },
            checks: [REBINDING_TEST_BODY],
          },
        ],
      }),
    };

    const names = createVersionOneNames({
      selected,
      versionOne: createVersionOneContent({ tool: catalogue, teams: [] }),
    });

    expect(names).toEqual({
      outcome: "failed",
      error: {
        kind: "version-one-names-refused",
        refusals: [
          { kind: "check-on-several-clauses", check: "rebinding#test-body", mechanism: "walker" },
        ],
      },
    });
  });
});

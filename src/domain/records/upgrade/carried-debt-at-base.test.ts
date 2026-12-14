import { assert, describe, expect, it } from "vitest";

import type { ClauseChecks } from "../../language-layer/clause-checks.ts";
import type { Check, Engine, Symptom } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { everyOk } from "../../settings/every-ok.ts";
import { type CarriedCarveOut, createCarriedDebtAtBase } from "./carried-debt-at-base.ts";
import type { CarriedEntry } from "./records-mapping.ts";

const WALKER: Engine = { name: "walker" };

const ESLINT: Engine = { name: "eslint" };

const LOOP_KEYWORD: Symptom = {
  ruleSet: "hone",
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const REBINDING: Symptom = { ...LOOP_KEYWORD, name: "rebinding", title: "Rebinding" };

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createClauseChecks = (clauses: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
}): ClauseChecks =>
  new Map([
    ["CD-15#loops", [{ ...LOOP_KEYWORD_LOOPS, clause: clauses.loops }]],
    [
      "CD-27#test-body-logic",
      [
        { ...LOOP_KEYWORD_TEST_BODY, clause: clauses.testBody },
        { ...REBINDING_TEST_BODY, clause: clauses.testBody },
      ],
    ],
  ]);

const CARVE_OUT: CarriedEntry = {
  kind: "file-carve-out",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "legacy loop",
  whyChain: ["a", "b", "c", "d", "e"],
};

const TEST_BODY_CARVE_OUT: CarriedEntry = { ...CARVE_OUT, clause: "CD-27#test-body-logic" };

const LOOPS_READ = {
  carveOut: "read",
  entry: CARVE_OUT,
} satisfies Omit<Extract<CarriedCarveOut, { readonly carveOut: "read" }>, "file" | "clause">;

const createDebt = (request: {
  readonly recordsFolder: RepoPath;
  readonly carveOuts: readonly CarriedCarveOut[];
  readonly clauseChecks: ClauseChecks;
}) =>
  createCarriedDebtAtBase({
    recordsFolder: request.recordsFolder,
    carveOuts: request.carveOuts,
    clauseChecks: request.clauseChecks,
  });

describe("createCarriedDebtAtBase writing the debt the base's file carve-outs would have been carried as", () => {
  it("writes the debt at the one check of the clause, in that symptom's debt file, carrying the entry word for word", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const clauseChecks = createClauseChecks({ loops, testBody });
    const paths = everyOk({
      entries: ["hone-records", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, fileA] = paths.value;
    const carveOuts = [{ ...LOOPS_READ, clause: loops, file: fileA }];

    const atBase = createDebt({ recordsFolder, carveOuts, clauseChecks });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/debt/loop-keyword.json",
          document: {
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: CARVE_OUT }],
          },
        },
      ],
      unmapped: [],
    });
  });

  it("writes the debt at each check of a two-check clause, in the debt file of each check's symptom", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const clauseChecks = createClauseChecks({ loops, testBody });
    const paths = everyOk({
      entries: ["hone-records", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, fileA] = paths.value;
    const carveOuts: readonly CarriedCarveOut[] = [
      { ...LOOPS_READ, file: fileA, clause: testBody, entry: TEST_BODY_CARVE_OUT },
    ];

    const atBase = createDebt({ recordsFolder, carveOuts, clauseChecks });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/debt/loop-keyword.json",
          document: {
            version: 2,
            records: [
              { answers: "loop-keyword#test-body", file: "src/a.ts", carried: TEST_BODY_CARVE_OUT },
            ],
          },
        },
        {
          file: "hone-records/debt/rebinding.json",
          document: {
            version: 2,
            records: [
              { answers: "rebinding#test-body", file: "src/a.ts", carried: TEST_BODY_CARVE_OUT },
            ],
          },
        },
      ],
      unmapped: [],
    });
  });

  it("writes one document for the debts of the same symptom, in the order the entries were read", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const clauseChecks = createClauseChecks({ loops, testBody });

    const paths = everyOk({
      entries: ["hone-records", "src/a.ts", "src/b.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, fileA, fileB] = paths.value;
    const other: CarriedEntry = { ...CARVE_OUT, file: "src/b.ts" };
    const carveOuts: readonly CarriedCarveOut[] = [
      { ...LOOPS_READ, clause: loops, file: fileA },
      { ...LOOPS_READ, clause: loops, file: fileB, entry: other },
    ];

    const atBase = createDebt({ recordsFolder, carveOuts, clauseChecks });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/debt/loop-keyword.json",
          document: {
            version: 2,
            records: [
              { answers: "loop-keyword#loops", file: "src/a.ts", carried: CARVE_OUT },
              { answers: "loop-keyword#loops", file: "src/b.ts", carried: other },
            ],
          },
        },
      ],
      unmapped: [],
    });
  });

  it("writes the debt in the records folder it is handed", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const clauseChecks = createClauseChecks({ loops, testBody });

    const paths = everyOk({
      entries: ["config/records", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, fileA] = paths.value;

    const atBase = createCarriedDebtAtBase({
      recordsFolder,
      carveOuts: [{ ...LOOPS_READ, clause: loops, file: fileA }],
      clauseChecks,
    });

    expect(atBase).toEqual({
      documents: [
        {
          file: "config/records/debt/loop-keyword.json",
          document: {
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: CARVE_OUT }],
          },
        },
      ],
      unmapped: [],
    });
  });

  it("writes a team check's debt in its rule set's records folder", () => {
    const clause = createClauseAddress("acme/CD-15#loops");
    assert(clause.outcome === "ok");
    const paths = everyOk({
      entries: ["hone-records", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, fileA] = paths.value;
    const symptom: Symptom = { ...LOOP_KEYWORD, ruleSet: clause.value.ruleSet };
    const check: Check = { ...LOOP_KEYWORD_LOOPS, symptom, clause: clause.value };
    const entry: CarriedEntry = { ...CARVE_OUT, clause: "acme/CD-15#loops" };

    const atBase = createCarriedDebtAtBase({
      recordsFolder,
      carveOuts: [{ ...LOOPS_READ, file: fileA, clause: clause.value, entry }],
      clauseChecks: new Map([["acme/CD-15#loops", [check]]]),
    });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/acme/debt/loop-keyword.json",
          document: {
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: entry }],
          },
        },
      ],
      unmapped: [],
    });
  });

  it("keeps a carve-out whose clause has no check in the run's catalogues as unmapped, beside the debt of those that map", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-99#unknown"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody, unknownAddress] = addresses.value;
    const clauseChecks = createClauseChecks({ loops, testBody });
    const paths = everyOk({
      entries: ["hone-records", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, fileA] = paths.value;
    const unknown: CarriedEntry = { ...CARVE_OUT, clause: "CD-99#unknown" };
    const carveOuts: readonly CarriedCarveOut[] = [
      {
        ...LOOPS_READ,
        file: fileA,
        clause: unknownAddress,
        entry: unknown,
      },
      { ...LOOPS_READ, clause: loops, file: fileA },
    ];

    const atBase = createDebt({ recordsFolder, carveOuts, clauseChecks });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/debt/loop-keyword.json",
          document: {
            version: 2,
            records: [{ answers: "loop-keyword#loops", file: "src/a.ts", carried: CARVE_OUT }],
          },
        },
      ],
      unmapped: [unknown],
    });
  });

  it("keeps an unreadable carve-out as unmapped, in the order the entries were read", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const clauseChecks = createClauseChecks({ loops, testBody });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const unreadable: CarriedEntry = { ...CARVE_OUT, clause: "not a clause" };
    const carveOuts: readonly CarriedCarveOut[] = [{ carveOut: "unreadable", entry: unreadable }];

    const atBase = createDebt({ recordsFolder: recordsFolder.value, carveOuts, clauseChecks });

    expect(atBase).toEqual({ documents: [], unmapped: [unreadable] });
  });

  it("writes and keeps nothing when the base held no carve-outs", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const clauseChecks = createClauseChecks({ loops, testBody });
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");

    const atBase = createDebt({ recordsFolder: recordsFolder.value, carveOuts: [], clauseChecks });

    expect(atBase).toEqual({ documents: [], unmapped: [] });
  });
});

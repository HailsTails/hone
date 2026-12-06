import { assert, describe, expect, it } from "vitest";

import type { ClauseChecks } from "../../language-layer/clause-checks.ts";
import type { Check, Engine, Symptom } from "../../language-layer/symptom-catalogue.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { clauseIdOf } from "../../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../rule-set/discipline-id-of.ts";
import { ruleSetNameOf } from "../../rule-set/rule-set-name-of.ts";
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

const LOOPS_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const TEST_BODY_CLAUSE: ClauseAddress = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [WALKER, ESLINT],
  forms: [],
  findingSpecifics: [],
};

const LOOP_KEYWORD_TEST_BODY: Check = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
};

const REBINDING_TEST_BODY: Check = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  clause: TEST_BODY_CLAUSE,
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
};

const CLAUSE_CHECKS: ClauseChecks = new Map([
  ["CD-15#loops", [LOOP_KEYWORD_LOOPS]],
  ["CD-27#test-body-logic", [LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY]],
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
  clause: LOOPS_CLAUSE,
  entry: CARVE_OUT,
} satisfies Omit<Extract<CarriedCarveOut, { readonly carveOut: "read" }>, "file">;

const HONE_RECORDS = repoPathOf("hone-records");

const debtAtBase = (request: { readonly carveOuts: readonly CarriedCarveOut[] }) =>
  createCarriedDebtAtBase({
    recordsFolder: HONE_RECORDS,
    carveOuts: request.carveOuts,
    clauseChecks: CLAUSE_CHECKS,
  });

describe("createCarriedDebtAtBase writing the debt the base's file carve-outs would have been carried as", () => {
  it("writes the debt at the one check of the clause, in that symptom's debt file, carrying the entry word for word", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const carveOuts = [{ ...LOOPS_READ, file: fileA.value }];

    const atBase = debtAtBase({ carveOuts });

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
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const carveOuts: readonly CarriedCarveOut[] = [
      { ...LOOPS_READ, file: fileA.value, clause: TEST_BODY_CLAUSE, entry: TEST_BODY_CARVE_OUT },
    ];

    const atBase = debtAtBase({ carveOuts });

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
    const paths = everyOk({ entries: ["src/a.ts", "src/b.ts"] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, fileB] = paths.value;
    const other: CarriedEntry = { ...CARVE_OUT, file: "src/b.ts" };
    const carveOuts: readonly CarriedCarveOut[] = [
      { ...LOOPS_READ, file: fileA },
      { ...LOOPS_READ, file: fileB, entry: other },
    ];

    const atBase = debtAtBase({ carveOuts });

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
    const paths = everyOk({
      entries: ["config/records", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [recordsFolder, fileA] = paths.value;

    const atBase = createCarriedDebtAtBase({
      recordsFolder,
      carveOuts: [{ ...LOOPS_READ, file: fileA }],
      clauseChecks: CLAUSE_CHECKS,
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
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const acme = { name: ruleSetNameOf("acme") };
    const clause: ClauseAddress = { ...LOOPS_CLAUSE, ruleSet: acme };
    const symptom: Symptom = { ...LOOP_KEYWORD, ruleSet: acme };
    const check: Check = { ...LOOP_KEYWORD_LOOPS, symptom, clause };
    const entry: CarriedEntry = { ...CARVE_OUT, clause: "acme/CD-15#loops" };

    const atBase = createCarriedDebtAtBase({
      recordsFolder: HONE_RECORDS,
      carveOuts: [{ ...LOOPS_READ, file: fileA.value, clause, entry }],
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
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const unknown: CarriedEntry = { ...CARVE_OUT, clause: "CD-99#unknown" };
    const carveOuts: readonly CarriedCarveOut[] = [
      {
        ...LOOPS_READ,
        file: fileA.value,
        clause: {
          ...LOOPS_CLAUSE,
          discipline: disciplineIdOf("CD-99"),
          clause: clauseIdOf("unknown"),
        },
        entry: unknown,
      },
      { ...LOOPS_READ, file: fileA.value },
    ];

    const atBase = debtAtBase({ carveOuts });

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
    const unreadable: CarriedEntry = { ...CARVE_OUT, clause: "not a clause" };
    const carveOuts: readonly CarriedCarveOut[] = [{ carveOut: "unreadable", entry: unreadable }];

    const atBase = debtAtBase({ carveOuts });

    expect(atBase).toEqual({ documents: [], unmapped: [unreadable] });
  });

  it("writes and keeps nothing when the base held no carve-outs", () => {
    const atBase = debtAtBase({ carveOuts: [] });

    expect(atBase).toEqual({ documents: [], unmapped: [] });
  });
});

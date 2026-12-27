import { assert, describe, expect, it } from "vitest";

import type { Check, Engine, Symptom } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import { createClauseIndex } from "../../rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../rule-set/upgrade/create-clause-address.ts";
import { type CarriedCarveOut, createCarriedDebtAtBase } from "./carried-debt-at-base.ts";
import type { ClauseChecks } from "./clause-checks.ts";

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
} satisfies Check;

const LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: [{ name: "a-for-loop", fix: "Write out each case the loop would visit." }],
  findingSpecifics: [],
} satisfies Check;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: [
    {
      name: "a-let",
      fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
    },
  ],
  findingSpecifics: [],
} satisfies Check;

const LOOPS_CHECKS = [LOOP_KEYWORD_LOOPS];

const TEST_BODY_CHECKS = [LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY];

const CARVE_OUT = {
  kind: "file-carve-out",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "legacy loop",
  whyChain: ["a", "b", "c", "d", "e"],
};

const LOOPS_READ = {
  carveOut: "read",
  entry: CARVE_OUT,
} satisfies Omit<
  Extract<CarriedCarveOut<unknown>, { readonly carveOut: "read" }>,
  "file" | "clause"
>;

describe("createCarriedDebtAtBase writing the debt the base's file carve-outs would have been carried as", () => {
  it("writes the debt at the one check of the clause, in that symptom's debt file, carrying the entry word for word", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const carveOuts = [{ ...LOOPS_READ, clause: loops.value, file: fileA.value }];
    const clauseChecks: ClauseChecks = createClauseIndex({
      entries: [
        [loops.value, LOOPS_CHECKS],
        [testBody.value, TEST_BODY_CHECKS],
      ],
    });

    const atBase = createCarriedDebtAtBase({
      recordsFolder: recordsFolder.value,
      carveOuts,
      versionOne: { clauseChecks },
    });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/debt/loop-keyword.json",
          version: 2,
          records: [
            {
              kind: "carried",
              answers: "loop-keyword#loops",
              file: "src/a.ts",
              carried: CARVE_OUT,
            },
          ],
        },
      ],
      unmapped: [],
    });
  });

  it("writes the debt at each check of a two-check clause, in the debt file of each check's symptom", () => {
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const testBodyCarveOut = { ...CARVE_OUT, clause: "CD-27#test-body-logic" };
    const carveOuts: readonly CarriedCarveOut<unknown>[] = [
      { ...LOOPS_READ, file: fileA.value, clause: testBody.value, entry: testBodyCarveOut },
    ];
    const clauseChecks: ClauseChecks = createClauseIndex({
      entries: [[testBody.value, TEST_BODY_CHECKS]],
    });

    const atBase = createCarriedDebtAtBase({
      recordsFolder: recordsFolder.value,
      carveOuts,
      versionOne: { clauseChecks },
    });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/debt/loop-keyword.json",
          version: 2,
          records: [
            {
              kind: "carried",
              answers: "loop-keyword#test-body",
              file: "src/a.ts",
              carried: testBodyCarveOut,
            },
          ],
        },
        {
          file: "hone-records/debt/rebinding.json",
          version: 2,
          records: [
            {
              kind: "carried",
              answers: "rebinding#test-body",
              file: "src/a.ts",
              carried: testBodyCarveOut,
            },
          ],
        },
      ],
      unmapped: [],
    });
  });

  it("writes one document for the debts of the same symptom, in the order the entries were read", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");

    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const other = { ...CARVE_OUT, file: "src/b.ts" };
    const carveOuts: readonly CarriedCarveOut<unknown>[] = [
      { ...LOOPS_READ, clause: loops.value, file: fileA.value },
      { ...LOOPS_READ, clause: loops.value, file: fileB.value, entry: other },
    ];
    const clauseChecks: ClauseChecks = createClauseIndex({
      entries: [
        [loops.value, LOOPS_CHECKS],
        [testBody.value, TEST_BODY_CHECKS],
      ],
    });

    const atBase = createCarriedDebtAtBase({
      recordsFolder: recordsFolder.value,
      carveOuts,
      versionOne: { clauseChecks },
    });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/debt/loop-keyword.json",
          version: 2,
          records: [
            {
              kind: "carried",
              answers: "loop-keyword#loops",
              file: "src/a.ts",
              carried: CARVE_OUT,
            },
            { kind: "carried", answers: "loop-keyword#loops", file: "src/b.ts", carried: other },
          ],
        },
      ],
      unmapped: [],
    });
  });

  it("writes the debt in the records folder it is handed", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");

    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const clauseChecks: ClauseChecks = createClauseIndex({
      entries: [
        [loops.value, LOOPS_CHECKS],
        [testBody.value, TEST_BODY_CHECKS],
      ],
    });

    const atBase = createCarriedDebtAtBase({
      recordsFolder: recordsFolder.value,
      carveOuts: [{ ...LOOPS_READ, clause: loops.value, file: fileA.value }],
      versionOne: { clauseChecks },
    });

    expect(atBase).toEqual({
      documents: [
        {
          file: "config/records/debt/loop-keyword.json",
          version: 2,
          records: [
            {
              kind: "carried",
              answers: "loop-keyword#loops",
              file: "src/a.ts",
              carried: CARVE_OUT,
            },
          ],
        },
      ],
      unmapped: [],
    });
  });

  it("writes a team check's debt in its rule set's records folder", () => {
    const clause = createClauseAddress("acme/CD-15#loops");
    assert(clause.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const symptom: Symptom = { ...LOOP_KEYWORD, ruleSet: clause.value.ruleSet };
    const check: Check = { ...LOOP_KEYWORD_LOOPS, symptom };
    const entry = { ...CARVE_OUT, clause: "acme/CD-15#loops" };
    const clauseChecks: ClauseChecks = createClauseIndex({
      entries: [[clause.value, [check]]],
    });

    const atBase = createCarriedDebtAtBase({
      recordsFolder: recordsFolder.value,
      carveOuts: [{ ...LOOPS_READ, file: fileA.value, clause: clause.value, entry }],
      versionOne: { clauseChecks },
    });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/acme/debt/loop-keyword.json",
          version: 2,
          records: [
            { kind: "carried", answers: "loop-keyword#loops", file: "src/a.ts", carried: entry },
          ],
        },
      ],
      unmapped: [],
    });
  });

  it("keeps a carve-out whose clause has no check in the run's catalogues as unmapped, beside the debt of those that map", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const unknownAddress = createClauseAddress("CD-99#unknown");
    assert(unknownAddress.outcome === "ok");
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const unknown = { ...CARVE_OUT, clause: "CD-99#unknown" };
    const carveOuts: readonly CarriedCarveOut<unknown>[] = [
      {
        ...LOOPS_READ,
        file: fileA.value,
        clause: unknownAddress.value,
        entry: unknown,
      },
      { ...LOOPS_READ, clause: loops.value, file: fileA.value },
    ];
    const clauseChecks: ClauseChecks = createClauseIndex({
      entries: [
        [loops.value, LOOPS_CHECKS],
        [testBody.value, TEST_BODY_CHECKS],
      ],
    });

    const atBase = createCarriedDebtAtBase({
      recordsFolder: recordsFolder.value,
      carveOuts,
      versionOne: { clauseChecks },
    });

    expect(atBase).toEqual({
      documents: [
        {
          file: "hone-records/debt/loop-keyword.json",
          version: 2,
          records: [
            {
              kind: "carried",
              answers: "loop-keyword#loops",
              file: "src/a.ts",
              carried: CARVE_OUT,
            },
          ],
        },
      ],
      unmapped: [unknown],
    });
  });

  it("keeps an unreadable carve-out as unmapped, in the order the entries were read", () => {
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const clauseChecks: ClauseChecks = createClauseIndex({ entries: [] });
    const unreadable = { ...CARVE_OUT, clause: "not a clause" };
    const carveOuts: readonly CarriedCarveOut<unknown>[] = [
      { carveOut: "unreadable", entry: unreadable },
    ];

    const atBase = createCarriedDebtAtBase({
      recordsFolder: recordsFolder.value,
      carveOuts,
      versionOne: { clauseChecks },
    });

    expect(atBase).toEqual({ documents: [], unmapped: [unreadable] });
  });

  it("writes and keeps nothing when the base held no carve-outs", () => {
    const recordsFolder = createRepoPath("hone-records");
    assert(recordsFolder.outcome === "ok");
    const clauseChecks: ClauseChecks = createClauseIndex({ entries: [] });

    const atBase = createCarriedDebtAtBase({
      recordsFolder: recordsFolder.value,
      carveOuts: [],
      versionOne: { clauseChecks },
    });

    expect(atBase).toEqual({ documents: [], unmapped: [] });
  });
});

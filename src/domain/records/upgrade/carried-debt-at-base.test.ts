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

const LOOP_KEYWORD_DEBT = repoPathOf("hone-records/debt/loop-keyword.json");

const REBINDING_DEBT = repoPathOf("hone-records/debt/rebinding.json");

const CARVE_OUT: CarriedEntry = {
  kind: "file-carve-out",
  clause: "CD-15#loops",
  file: "src/a.ts",
  reason: "legacy loop",
  whyChain: ["a", "b", "c", "d", "e"],
};

const TEST_BODY_CARVE_OUT: CarriedEntry = { ...CARVE_OUT, clause: "CD-27#test-body-logic" };

const LOOPS_READ: CarriedCarveOut = {
  carveOut: "read",
  clause: LOOPS_CLAUSE,
  file: repoPathOf("src/a.ts"),
  entry: CARVE_OUT,
};

const HONE_RECORDS = repoPathOf("hone-records");

const debtAtBase = (request: { readonly carveOuts: readonly CarriedCarveOut[] }) =>
  createCarriedDebtAtBase({
    recordsFolder: HONE_RECORDS,
    carveOuts: request.carveOuts,
    clauseChecks: CLAUSE_CHECKS,
  });

describe("createCarriedDebtAtBase writing the debt the base's file carve-outs would have been carried as", () => {
  it("writes the debt at the one check of the clause, in that symptom's debt file, carrying the entry word for word", () => {
    const carveOuts = [LOOPS_READ];

    const atBase = debtAtBase({ carveOuts });

    expect(atBase).toEqual({
      documents: [
        {
          file: LOOP_KEYWORD_DEBT,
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
    const carveOuts: readonly CarriedCarveOut[] = [
      { ...LOOPS_READ, clause: TEST_BODY_CLAUSE, entry: TEST_BODY_CARVE_OUT },
    ];

    const atBase = debtAtBase({ carveOuts });

    expect(atBase).toEqual({
      documents: [
        {
          file: LOOP_KEYWORD_DEBT,
          document: {
            version: 2,
            records: [
              { answers: "loop-keyword#test-body", file: "src/a.ts", carried: TEST_BODY_CARVE_OUT },
            ],
          },
        },
        {
          file: REBINDING_DEBT,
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
    const other: CarriedEntry = { ...CARVE_OUT, file: "src/b.ts" };
    const carveOuts: readonly CarriedCarveOut[] = [
      LOOPS_READ,
      { ...LOOPS_READ, file: repoPathOf("src/b.ts"), entry: other },
    ];

    const atBase = debtAtBase({ carveOuts });

    expect(atBase).toEqual({
      documents: [
        {
          file: LOOP_KEYWORD_DEBT,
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
    const recordsFolder = createRepoPath("config/records");
    assert(recordsFolder.outcome === "ok");

    const atBase = createCarriedDebtAtBase({
      recordsFolder: recordsFolder.value,
      carveOuts: [LOOPS_READ],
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
    const acme = { name: ruleSetNameOf("acme") };
    const clause: ClauseAddress = { ...LOOPS_CLAUSE, ruleSet: acme };
    const symptom: Symptom = { ...LOOP_KEYWORD, ruleSet: acme };
    const check: Check = { ...LOOP_KEYWORD_LOOPS, symptom, clause };
    const entry: CarriedEntry = { ...CARVE_OUT, clause: "acme/CD-15#loops" };

    const atBase = createCarriedDebtAtBase({
      recordsFolder: HONE_RECORDS,
      carveOuts: [{ ...LOOPS_READ, clause, entry }],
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
    const unknown: CarriedEntry = { ...CARVE_OUT, clause: "CD-99#unknown" };
    const carveOuts: readonly CarriedCarveOut[] = [
      {
        ...LOOPS_READ,
        clause: {
          ...LOOPS_CLAUSE,
          discipline: disciplineIdOf("CD-99"),
          clause: clauseIdOf("unknown"),
        },
        entry: unknown,
      },
      LOOPS_READ,
    ];

    const atBase = debtAtBase({ carveOuts });

    expect(atBase).toEqual({
      documents: [
        {
          file: LOOP_KEYWORD_DEBT,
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

import { assert, describe, expect, it, vi } from "vitest";

import type { Finding, GovernedRun } from "../../../domain/finding/governance.ts";
import type {
  Check,
  Engine,
  Principle,
  RecordKind,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../../domain/rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import type { RuleSetCatalogue } from "../../../domain/settings/check-choices.ts";
import type {
  EngineFindings,
  EnginePass,
  EnginePassFailure,
} from "../../ports/upgrade/engine-pass.ts";
import { createAnsweringOracle } from "./answering-oracle.ts";

const AUDIT = "walker" as const;

const NO_HIDDEN_EFFECTS: Principle = { name: "no-hidden-effects", title: "No hidden effects" };

const DEBT_KIND: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION_KIND: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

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

const REBINDING: Symptom = {
  ruleSet: "hone",
  name: "rebinding",
  title: "Rebinding",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const LOOPS_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-15"),
  clause: clauseIdOf("loops"),
};

const TEST_BODY_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};

const LAYERING_CLAUSE = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-13"),
  clause: clauseIdOf("layering"),
};

const LOOP_KEYWORD_LOOPS: Check = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  clause: LOOPS_CLAUSE,
  engines: [WALKER, ESLINT_ENGINE],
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

const SETTINGS_CATALOGUE: SymptomCatalogue = {
  principles: [NO_HIDDEN_EFFECTS],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [LOOP_KEYWORD, REBINDING],
  clauses: [
    { clause: LOOPS_CLAUSE, sight: { kind: "one-symptom", symptom: LOOP_KEYWORD } },
    {
      clause: TEST_BODY_CLAUSE,
      sight: {
        kind: "symptom-by-form",
        forms: [
          { form: "a-for-loop", symptom: LOOP_KEYWORD },
          { form: "a-let", symptom: REBINDING },
        ],
      },
    },
    { clause: LAYERING_CLAUSE, sight: { kind: "one-symptom", symptom: REBINDING } },
  ],
  checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
  namedBans: [],
};

const CATALOGUES: readonly RuleSetCatalogue[] = [
  { ruleSet: TOOL_RULE_SET, catalogue: SETTINGS_CATALOGUE },
];

const SRC_A = "src/a.ts";

const CARVE_OUT = {
  kind: "file-carve-out",
  clause: LOOPS_CLAUSE,
  mechanism: AUDIT,
  reason: "legacy loop",
} satisfies Omit<Extract<ExceptionRecord, { kind: "file-carve-out" }>, "file">;

const LOOP_FINDING = {
  clause: LOOPS_CLAUSE,
  anchor: { line: 3, column: 1 },
  snippet: "the loop line",
  mechanism: AUDIT,
  check: "loop-keyword#loops",
} satisfies Omit<Finding, "file">;

const QUIET_RUN: GovernedRun = { mechanism: AUDIT, nativeExceptions: [], coverableKinds: [] };

const LOOP_SUPPRESSION = {
  kind: "inline-disable",
  clause: LOOPS_CLAUSE,
  line: 3,
  text: "// @ts-expect-error legacy interop",
  reach: "one-clause",
} satisfies Omit<
  Extract<GovernedRun["nativeExceptions"][number], { kind: "inline-disable" }>,
  "file"
>;

const oracleOver = (request: { readonly pass: Result<EngineFindings, EnginePassFailure> }) => {
  const enginePass: EnginePass = {
    findingsFor: vi.fn<EnginePass["findingsFor"]>().mockResolvedValue(request.pass),
  };
  return { enginePass, oracle: createAnsweringOracle({ enginePass, catalogues: CATALOGUES }) };
};

describe("createAnsweringOracle", () => {
  it("credits a carve-out with the check of a finding the version 1 answerer let it exempt", async () => {
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const carveOut: ExceptionRecord = { ...CARVE_OUT, file: srcA.value };
    const loopFinding: Finding = { ...LOOP_FINDING, file: srcA.value };

    const { oracle } = oracleOver({
      pass: { outcome: "ok", value: { findings: [loopFinding], runs: [QUIET_RUN] } },
    });
    const answered = await oracle.answer({ records: [carveOut] });

    expect(answered).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: carveOut,
          answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });
  });

  it("answers nothing for a carve-out no finding and no suppression reached", async () => {
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const carveOut: ExceptionRecord = { ...CARVE_OUT, file: srcA.value };

    const { oracle } = oracleOver({
      pass: { outcome: "ok", value: { findings: [], runs: [QUIET_RUN] } },
    });
    const answered = await oracle.answer({ records: [carveOut] });

    expect(answered).toEqual({
      outcome: "ok",
      value: [{ kind: "file-carve-out", record: carveOut, answer: { credit: "nothing" } }],
    });
  });

  it("answers suppression-only for a carve-out only a native suppression at its clause and file reached", async () => {
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const carveOut: ExceptionRecord = { ...CARVE_OUT, file: srcA.value };
    const suppressingRun: GovernedRun = {
      mechanism: AUDIT,
      nativeExceptions: [{ ...LOOP_SUPPRESSION, file: srcA.value }],
      coverableKinds: ["inline-disable"],
    };

    const { oracle } = oracleOver({
      pass: { outcome: "ok", value: { findings: [], runs: [suppressingRun] } },
    });
    const answered = await oracle.answer({ records: [carveOut] });

    expect(answered).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: carveOut,
          answer: { credit: "suppression-only", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });
  });

  it("asks the engine pass for the findings with every record the file holds", async () => {
    const bFile = createRepoPath("src/b.ts");
    assert(bFile.outcome === "ok");
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const carveOut: ExceptionRecord = { ...CARVE_OUT, file: srcA.value };

    const authorised: ExceptionRecord = {
      kind: "authorised-location",
      clause: LOOPS_CLAUSE,
      mechanism: AUDIT,
      file: bFile.value,
      reason: "kept",
    };
    const { oracle, enginePass } = oracleOver({
      pass: { outcome: "ok", value: { findings: [], runs: [QUIET_RUN] } },
    });
    await oracle.answer({ records: [authorised, carveOut] });
    expect(enginePass.findingsFor).toHaveBeenCalledWith({ records: [authorised, carveOut] });
  });

  it("fails as the engine pass did when it could not run", async () => {
    const srcA = createRepoPath(SRC_A);
    assert(srcA.outcome === "ok");
    const carveOut: ExceptionRecord = { ...CARVE_OUT, file: srcA.value };

    const { oracle } = oracleOver({
      pass: {
        outcome: "failed",
        error: { kind: "version-one-run-failed", detail: "the eslint runner threw" },
      },
    });
    const answered = await oracle.answer({ records: [carveOut] });

    expect(answered).toEqual({
      outcome: "failed",
      error: { kind: "version-one-run-failed", detail: "the eslint runner threw" },
    });
  });
});

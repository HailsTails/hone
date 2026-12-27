import { assert, describe, expect, it, vi } from "vitest";

import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomAddress,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import {
  createVersionOneContent,
  type ToolUpgradeCatalogue,
  type VersionOneContent,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type {
  Finding,
  GovernedRun,
} from "../../../domain/records/upgrade/version-one-observation-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import type {
  EngineFindings,
  EnginePass,
  EnginePassFailure,
} from "../../ports/upgrade/engine-pass.ts";
import { createAnsweringOracle } from "./answering-oracle.ts";

const AUDIT = "walker" as const;

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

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

const LOOP_KEYWORD_ADDRESS: SymptomAddress = { ruleSet: "hone", name: "loop-keyword" };

const REBINDING_ADDRESS: SymptomAddress = { ruleSet: "hone", name: "rebinding" };

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT_ENGINE],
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

const QUIET_RUN: GovernedRun = { mechanism: AUDIT, nativeExceptions: [], coverableKinds: [] };

const createSettingsCatalogue = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
}) => {
  const settingsCatalogue: SymptomCatalogue = {
    principles: [NO_HIDDEN_EFFECTS],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
    symptoms: [LOOP_KEYWORD, REBINDING],
    reviewOnlyChecks: [],
    checks: [LOOP_KEYWORD_LOOPS, LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
    namedBans: [],
  };

  const tool: ToolUpgradeCatalogue = {
    catalogue: settingsCatalogue,
    versionOneClauses: createMemberClauseIndex({
      members: [
        {
          clause: request.loops,
          sight: { kind: "one-symptom", symptom: LOOP_KEYWORD_ADDRESS },
          checks: [LOOP_KEYWORD_LOOPS],
        },
        {
          clause: request.testBody,
          sight: {
            kind: "symptom-by-form",
            forms: [
              { form: "a-for-loop", symptom: LOOP_KEYWORD_ADDRESS },
              { form: "a-let", symptom: REBINDING_ADDRESS },
            ],
          },
          checks: [LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
        },
        {
          clause: request.layering,
          sight: { kind: "one-symptom", symptom: REBINDING_ADDRESS },
          checks: [],
        },
      ],
    }),
  };

  return { tool };
};

const createSettingsFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
  readonly file: RepoPath;
}) => {
  const settings = createSettingsCatalogue(request);

  const carveOut: ExceptionRecord = {
    kind: "file-carve-out",
    clause: request.loops,
    mechanism: AUDIT,
    file: request.file,
    reason: "legacy loop",
  };

  const loopFinding: Finding = {
    clause: request.loops,
    file: request.file,
    anchor: { line: 3, column: 1 },
    snippet: "the loop line",
    mechanism: AUDIT,
    check: "loop-keyword#loops",
  };

  const suppressingRun: GovernedRun = {
    mechanism: AUDIT,
    nativeExceptions: [
      {
        kind: "inline-disable",
        clause: request.loops,
        file: request.file,
        line: 3,
        text: "// @ts-expect-error legacy interop",
        reach: "one-clause",
      },
    ],
    coverableKinds: ["inline-disable"],
  };

  return { ...settings, carveOut, loopFinding, suppressingRun };
};

const createOracleWithPass = (request: {
  readonly pass: Result<EngineFindings, EnginePassFailure>;
  readonly versionOne: VersionOneContent;
}) => {
  const enginePass: EnginePass = {
    findingsFor: vi.fn<EnginePass["findingsFor"]>().mockResolvedValue(request.pass),
  };
  return {
    enginePass,
    oracle: createAnsweringOracle({ enginePass, versionOne: request.versionOne }),
  };
};

describe("createAnsweringOracle", () => {
  it("credits a carve-out with the check of a finding the version 1 answerer let it exempt", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      file: file.value,
    });

    const { oracle } = createOracleWithPass({
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
      pass: { outcome: "ok", value: { findings: [fixtures.loopFinding], runs: [QUIET_RUN] } },
    });

    const answers = await oracle.answer({ records: [fixtures.carveOut] });

    expect(answers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: fixtures.carveOut,
          answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });
  });

  it("answers nothing for a carve-out no finding and no suppression reached", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      file: file.value,
    });

    const { oracle } = createOracleWithPass({
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
      pass: { outcome: "ok", value: { findings: [], runs: [QUIET_RUN] } },
    });

    const answers = await oracle.answer({ records: [fixtures.carveOut] });

    expect(answers).toEqual({
      outcome: "ok",
      value: [{ kind: "file-carve-out", record: fixtures.carveOut, answer: { credit: "nothing" } }],
    });
  });

  it("answers suppression-only for a carve-out only a native suppression at its clause and file reached", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      file: file.value,
    });

    const { oracle } = createOracleWithPass({
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
      pass: { outcome: "ok", value: { findings: [], runs: [fixtures.suppressingRun] } },
    });

    const answers = await oracle.answer({ records: [fixtures.carveOut] });

    expect(answers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: fixtures.carveOut,
          answer: { credit: "suppression-only", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });
  });

  it("asks the engine pass for the findings with every record the file holds", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      file: srcA.value,
    });

    const authorised: ExceptionRecord = {
      kind: "authorised-location",
      clause: loops.value,
      mechanism: AUDIT,
      file: srcB.value,
      reason: "kept",
    };
    const { oracle, enginePass } = createOracleWithPass({
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
      pass: { outcome: "ok", value: { findings: [], runs: [QUIET_RUN] } },
    });

    await oracle.answer({ records: [authorised, fixtures.carveOut] });

    expect(enginePass.findingsFor).toHaveBeenCalledWith({
      records: [authorised, fixtures.carveOut],
    });
  });

  it("fails as the engine pass did when it could not run", async () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");
    const fixtures = createSettingsFixtures({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
      file: file.value,
    });

    const { oracle } = createOracleWithPass({
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
      pass: {
        outcome: "failed",
        error: { kind: "check-without-projected-rule", check: "loop-keyword#loops" },
      },
    });

    const answers = await oracle.answer({ records: [fixtures.carveOut] });

    expect(answers).toEqual({
      outcome: "failed",
      error: { kind: "check-without-projected-rule", check: "loop-keyword#loops" },
    });
  });
});

import { assert, describe, expect, it } from "vitest";

import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type { GovernanceResult } from "../../../domain/records/upgrade/discipline-exceptions/governance.ts";
import {
  createVersionOneContent,
  type ToolUpgradeCatalogue,
} from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { Finding } from "../../../domain/records/upgrade/version-one-observation-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { createMemberClauseIndex } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { createRecordAnswers } from "./record-answers.ts";

const AUDIT = "walker" as const;

const ESLINT = "eslint" as const;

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

const NOTHING_GOVERNED: GovernanceResult = {
  findings: [],
  exempted: [],
  stale: [],
  forfeited: [],
  doublyHeld: [],
  unrecorded: [],
};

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
          sight: {
            kind: "one-symptom",
            symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
          },
          checks: [LOOP_KEYWORD_LOOPS],
        },
        {
          clause: request.testBody,
          sight: {
            kind: "symptom-by-form",
            forms: [
              { form: "a-for-loop", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
              { form: "a-let", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
            ],
          },
          checks: [LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
        },
        {
          clause: request.layering,
          sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
          checks: [],
        },
      ],
    }),
  };

  return { tool };
};

const createFileFixtures = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly file: RepoPath;
}) => {
  const carveOut: ExceptionRecord = {
    kind: "file-carve-out",
    clause: request.loops,
    mechanism: AUDIT,
    file: request.file,
    reason: "legacy loop",
  };

  const authorised: ExceptionRecord = {
    kind: "authorised-location",
    clause: request.testBody,
    mechanism: AUDIT,
    file: request.file,
    reason: "kept",
  };

  const loopFinding: Finding = {
    clause: request.loops,
    file: request.file,
    anchor: { line: 3, column: 1 },
    snippet: "the loop line",
    mechanism: AUDIT,
    check: "loop-keyword#loops",
  };

  const suppressionInA = {
    kind: "inline-disable",
    clause: request.loops,
    file: request.file,
    line: 3,
    text: "// @ts-expect-error legacy interop",
    reach: "one-clause",
  } as const;

  const authorisedOnLoops: ExceptionRecord = { ...authorised, clause: request.loops };

  return { carveOut, authorised, loopFinding, suppressionInA, authorisedOnLoops };
};

describe("createRecordAnswers crediting a file carve-out with the findings it exempted", () => {
  it("credits the check a finding names", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const recordAnswers = createRecordAnswers({
      records: [files.carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [{ finding: files.loopFinding, by: [files.carveOut] }],
      },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: files.carveOut,
          answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });
  });

  it("credits each check of the findings a carve-out exempted, in the order the findings came", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const carveOut: ExceptionRecord = { ...files.carveOut, clause: testBody.value };
    const forLoop: Finding = {
      ...files.loopFinding,
      clause: testBody.value,
      check: "loop-keyword#test-body",
    };
    const rebinding: Finding = {
      ...files.loopFinding,
      clause: testBody.value,
      check: "rebinding#test-body",
    };

    const recordAnswers = createRecordAnswers({
      records: [carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          { finding: forLoop, by: [carveOut] },
          { finding: rebinding, by: [carveOut] },
        ],
      },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: carveOut,
          answer: {
            credit: "findings",
            checks: [LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
          },
        },
      ],
    });
  });

  it("credits the one check of the clause run by the finding's mechanism when the finding names none", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });
    const { check, ...unidentified } = files.loopFinding;

    const recordAnswers = createRecordAnswers({
      records: [files.carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          {
            finding: { ...unidentified, mechanism: ESLINT },
            by: [files.carveOut],
          },
        ],
      },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: files.carveOut,
          answer: { credit: "findings", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });
  });

  it("fails when a finding names no check and its mechanism runs two checks of the clause", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });
    const { check, ...unidentified } = files.loopFinding;

    const carveOut: ExceptionRecord = { ...files.carveOut, clause: testBody.value };

    const recordAnswers = createRecordAnswers({
      records: [carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          {
            finding: { ...unidentified, clause: testBody.value },
            by: [carveOut],
          },
        ],
      },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "failed",
      error: {
        kind: "finding-not-attributable",
        clause: "CD-27#test-body-logic",
        file: "src/a.ts",
        check: undefined,
      },
    });
  });

  it("credits the check the finding's symptom reading picks when its mechanism runs two checks of the clause", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });
    const { check, ...unidentified } = files.loopFinding;

    const carveOut: ExceptionRecord = { ...files.carveOut, clause: testBody.value };
    const letFinding: Finding = {
      ...unidentified,
      clause: testBody.value,
      remedy: { form: "a-let" },
    };

    const recordAnswers = createRecordAnswers({
      records: [carveOut],
      governed: { ...NOTHING_GOVERNED, exempted: [{ finding: letFinding, by: [carveOut] }] },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: carveOut,
          answer: { credit: "findings", checks: [REBINDING_TEST_BODY] },
        },
      ],
    });
  });

  it("fails when a finding names a check its mechanism does not run, which version 2 would never site", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const carveOut: ExceptionRecord = { ...files.carveOut, clause: testBody.value };
    const eslintFinding: Finding = {
      ...files.loopFinding,
      clause: testBody.value,
      mechanism: ESLINT,
      check: "rebinding#test-body",
    };

    const recordAnswers = createRecordAnswers({
      records: [carveOut],
      governed: { ...NOTHING_GOVERNED, exempted: [{ finding: eslintFinding, by: [carveOut] }] },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "failed",
      error: {
        kind: "finding-not-attributable",
        clause: "CD-27#test-body-logic",
        file: "src/a.ts",
        check: "rebinding#test-body",
      },
    });
  });

  it("fails when a finding's clause belongs to a team's rule set that isn't there", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });
    const teamLoops = createClauseAddress("acme/CD-15#loops");
    assert(teamLoops.outcome === "ok");

    const carveOut: ExceptionRecord = { ...files.carveOut, clause: teamLoops.value };
    const finding: Finding = { ...files.loopFinding, clause: teamLoops.value };

    const recordAnswers = createRecordAnswers({
      records: [carveOut],
      governed: { ...NOTHING_GOVERNED, exempted: [{ finding, by: [carveOut] }] },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "failed",
      error: {
        kind: "finding-not-attributable",
        clause: "acme/CD-15#loops",
        file: "src/a.ts",
        check: "loop-keyword#loops",
      },
    });
  });

  it("fails when a finding's clause isn't one of Hone's version 1 clauses", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const recordAnswers = createRecordAnswers({
      records: [files.carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [{ finding: files.loopFinding, by: [files.carveOut] }],
      },
      runs: [],
      versionOne: createVersionOneContent({
        tool: {
          catalogue: {
            principles: [],
            rules: [],
            cases: [],
            recipes: [],
            recordKinds: [],
            symptoms: [],
            reviewOnlyChecks: [],
            checks: [],
            namedBans: [],
          },
          versionOneClauses: createMemberClauseIndex({ members: [] }),
        },
        teams: [],
      }),
    });

    expect(recordAnswers).toEqual({
      outcome: "failed",
      error: {
        kind: "finding-not-attributable",
        clause: "CD-15#loops",
        file: "src/a.ts",
        check: "loop-keyword#loops",
      },
    });
  });

  it("fails when a finding names a check the clause does not hold", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const recordAnswers = createRecordAnswers({
      records: [files.carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          {
            finding: { ...files.loopFinding, check: "rebinding#test-body" },
            by: [files.carveOut],
          },
        ],
      },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "failed",
      error: {
        kind: "finding-not-attributable",
        clause: "CD-15#loops",
        file: "src/a.ts",
        check: "rebinding#test-body",
      },
    });
  });
});

describe("createRecordAnswers answering a file carve-out that exempted no finding", () => {
  it("answers nothing for a carve-out the governance found stale", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const recordAnswers = createRecordAnswers({
      records: [files.carveOut],
      governed: { ...NOTHING_GOVERNED, stale: [files.carveOut] },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [{ kind: "file-carve-out", record: files.carveOut, answer: { credit: "nothing" } }],
    });
  });

  it("answers suppression-only with the check of the native suppression a carve-out held up", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const recordAnswers = createRecordAnswers({
      records: [files.carveOut],
      governed: NOTHING_GOVERNED,
      runs: [
        {
          mechanism: AUDIT,
          nativeExceptions: [files.suppressionInA],
          coverableKinds: ["inline-disable"],
        },
      ],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: files.carveOut,
          answer: { credit: "suppression-only", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });
  });

  it("answers suppression-only with no check when no recordable suppression sits at the carve-out's file", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const recordAnswers = createRecordAnswers({
      records: [files.carveOut],
      governed: NOTHING_GOVERNED,
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: files.carveOut,
          answer: { credit: "suppression-only", checks: [] },
        },
      ],
    });
  });

  it("leaves a suppression in another file out of the checks a carve-out held up", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const elsewhere = { ...files.suppressionInA, file: srcB.value };

    const recordAnswers = createRecordAnswers({
      records: [files.carveOut],
      governed: NOTHING_GOVERNED,
      runs: [
        { mechanism: AUDIT, nativeExceptions: [elsewhere], coverableKinds: ["inline-disable"] },
      ],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: files.carveOut,
          answer: { credit: "suppression-only", checks: [] },
        },
      ],
    });
  });

  it("fails for a carve-out on a clause and file an authorised location also holds", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const recordAnswers = createRecordAnswers({
      records: [files.carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        doublyHeld: [{ clause: loops.value, file: srcA.value, mechanism: AUDIT }],
      },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "failed",
      error: { kind: "record-doubly-held", clause: "CD-15#loops", file: "src/a.ts" },
    });
  });
});

describe("createRecordAnswers crediting an authorised location with the findings it exempted", () => {
  it("credits the check a finding names, and no other check of the clause", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const recordAnswers = createRecordAnswers({
      records: [files.authorisedOnLoops],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [{ finding: files.loopFinding, by: [files.authorisedOnLoops] }],
      },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          record: files.authorisedOnLoops,
          answer: { reach: "answered-checks", checks: [LOOP_KEYWORD_LOOPS] },
        },
      ],
    });
  });

  it("credits each check of the findings it exempted, in the order the findings came", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const forLoop: Finding = {
      ...files.loopFinding,
      clause: testBody.value,
      check: "loop-keyword#test-body",
    };
    const rebinding: Finding = {
      ...files.loopFinding,
      clause: testBody.value,
      check: "rebinding#test-body",
    };

    const recordAnswers = createRecordAnswers({
      records: [files.authorised],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          { finding: forLoop, by: [files.authorised] },
          { finding: rebinding, by: [files.authorised] },
        ],
      },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          record: files.authorised,
          answer: {
            reach: "answered-checks",
            checks: [LOOP_KEYWORD_TEST_BODY, REBINDING_TEST_BODY],
          },
        },
      ],
    });
  });

  it("keeps the whole clause for a location that exempted no finding, stale or held up by a native suppression", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const staleAnswers = createRecordAnswers({
      records: [files.authorised],
      governed: { ...NOTHING_GOVERNED, stale: [files.authorised] },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });
    const unusedAnswers = createRecordAnswers({
      records: [files.authorised],
      governed: NOTHING_GOVERNED,
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(staleAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          record: files.authorised,
          answer: { reach: "whole-clause" },
        },
      ],
    });
    expect(unusedAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          record: files.authorised,
          answer: { reach: "whole-clause" },
        },
      ],
    });
  });

  it("fails when a finding it exempted cannot be sited at a check", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });

    const recordAnswers = createRecordAnswers({
      records: [files.authorisedOnLoops],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          {
            finding: { ...files.loopFinding, check: "rebinding#test-body" },
            by: [files.authorisedOnLoops],
          },
        ],
      },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "failed",
      error: {
        kind: "finding-not-attributable",
        clause: "CD-15#loops",
        file: "src/a.ts",
        check: "rebinding#test-body",
      },
    });
  });
});

describe("createRecordAnswers over every record of the file", () => {
  it("answers each file carve-out and authorised location, in the order the records were given", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });
    const second: ExceptionRecord = { ...files.carveOut, file: srcB.value };

    const recordAnswers = createRecordAnswers({
      records: [files.authorised, files.carveOut, second],
      governed: { ...NOTHING_GOVERNED, stale: [files.carveOut, second] },
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          record: files.authorised,
          answer: { reach: "whole-clause" },
        },
        { kind: "file-carve-out", record: files.carveOut, answer: { credit: "nothing" } },
        { kind: "file-carve-out", record: second, answer: { credit: "nothing" } },
      ],
    });
  });

  it("leaves a clause-wide carve-out out of the answers", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const layering = createClauseAddress("CD-13#layering");
    assert(layering.outcome === "ok");
    const fixtures = createSettingsCatalogue({
      loops: loops.value,
      testBody: testBody.value,
      layering: layering.value,
    });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({
      loops: loops.value,
      testBody: testBody.value,
      file: srcA.value,
    });
    const clauseWide: ExceptionRecord = {
      kind: "clause-wide-carve-out",
      clause: loops.value,
      mechanism: AUDIT,
      reason: "generated",
      whyChain: {
        whys: [
          { why: "Why one?", because: "Because one.", evidence: "a.ts:1" },
          { why: "Why two?", because: "Because two.", evidence: "a.ts:2" },
          { why: "Why three?", because: "Because three.", evidence: "a.ts:3" },
          { why: "Why four?", because: "Because four.", evidence: "a.ts:4" },
          { why: "Why five?", because: "Because five.", evidence: "a.ts:5" },
        ],
        rootCause: "Root cause.",
        rootCheck: "`git grep root` still returns a.ts:1.",
        readback: "Five, therefore four, therefore three, therefore two, therefore one.",
        owner: "capture 01a0b421",
      },
    };

    const recordAnswers = createRecordAnswers({
      records: [clauseWide, files.authorised],
      governed: NOTHING_GOVERNED,
      runs: [],
      versionOne: createVersionOneContent({ tool: fixtures.tool, teams: [] }),
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          record: files.authorised,
          answer: { reach: "whole-clause" },
        },
      ],
    });
  });
});

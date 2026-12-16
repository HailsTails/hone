import { assert, describe, expect, it } from "vitest";

import type { Finding } from "../../../domain/finding/governance.ts";
import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { GovernanceResult } from "../../../domain/records/discipline-exceptions/governance.ts";
import type { VersionOneWhyChain } from "../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import type { UpgradeCatalogue } from "../../../domain/records/upgrade/version-one-clauses.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { recordAnswersOf } from "./record-answers.ts";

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

const NOTHING_GOVERNED: GovernanceResult = {
  findings: [],
  exempted: [],
  stale: [],
  forfeited: [],
  doublyHeld: [],
  unrecorded: [],
};

const SETTINGS_ADDRESSES = ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const;

const createSettingsCatalogue = (request: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
  readonly layering: ClauseAddress;
}) => {
  const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: request.loops };
  const loopKeywordTestBody: Check = { ...LOOP_KEYWORD_TEST_BODY, clause: request.testBody };
  const rebindingTestBody: Check = { ...REBINDING_TEST_BODY, clause: request.testBody };

  const settingsCatalogue: SymptomCatalogue = {
    principles: [NO_HIDDEN_EFFECTS],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
    symptoms: [LOOP_KEYWORD, REBINDING],
    clauses: [
      { clause: request.loops, sight: { kind: "one-symptom", symptom: LOOP_KEYWORD } },
      {
        clause: request.testBody,
        sight: {
          kind: "symptom-by-form",
          forms: [
            { form: "a-for-loop", symptom: LOOP_KEYWORD },
            { form: "a-let", symptom: REBINDING },
          ],
        },
      },
      { clause: request.layering, sight: { kind: "one-symptom", symptom: REBINDING } },
    ],
    checks: [loopKeywordLoops, loopKeywordTestBody, rebindingTestBody],
    namedBans: [],
  };

  const catalogues: readonly UpgradeCatalogue[] = [
    {
      ruleSet: TOOL_RULE_SET,
      catalogue: settingsCatalogue,
      versionOneClauses: [
        {
          clause: request.loops,
          sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
          checks: [loopKeywordLoops],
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
          checks: [loopKeywordTestBody, rebindingTestBody],
        },
        {
          clause: request.layering,
          sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" } },
          checks: [],
        },
      ],
    },
  ];

  return { loopKeywordLoops, loopKeywordTestBody, rebindingTestBody, catalogues };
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

describe("recordAnswersOf crediting a file carve-out with the findings it exempted", () => {
  it("credits the check a finding names", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
      records: [files.carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [{ finding: files.loopFinding, by: [files.carveOut] }],
      },
      runs: [],
      catalogues: fixtures.catalogues,
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: files.carveOut,
          answer: { credit: "findings", checks: [fixtures.loopKeywordLoops] },
        },
      ],
    });
  });

  it("credits each check of the findings a carve-out exempted, in the order the findings came", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const carveOut: ExceptionRecord = { ...files.carveOut, clause: testBody };
    const forLoop: Finding = {
      ...files.loopFinding,
      clause: testBody,
      check: "loop-keyword#test-body",
    };
    const rebinding: Finding = {
      ...files.loopFinding,
      clause: testBody,
      check: "rebinding#test-body",
    };

    const recordAnswers = recordAnswersOf({
      records: [carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          { finding: forLoop, by: [carveOut] },
          { finding: rebinding, by: [carveOut] },
        ],
      },
      runs: [],
      catalogues: fixtures.catalogues,
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: carveOut,
          answer: {
            credit: "findings",
            checks: [fixtures.loopKeywordTestBody, fixtures.rebindingTestBody],
          },
        },
      ],
    });
  });

  it("credits the one check of the clause run by the finding's mechanism when the finding names none", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
      records: [files.carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          {
            finding: { ...files.loopFinding, mechanism: ESLINT, check: undefined },
            by: [files.carveOut],
          },
        ],
      },
      runs: [],
      catalogues: fixtures.catalogues,
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: files.carveOut,
          answer: { credit: "findings", checks: [fixtures.loopKeywordLoops] },
        },
      ],
    });
  });

  it("fails when a finding names no check and its mechanism runs two checks of the clause", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const carveOut: ExceptionRecord = { ...files.carveOut, clause: testBody };

    const recordAnswers = recordAnswersOf({
      records: [carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          {
            finding: { ...files.loopFinding, clause: testBody, check: undefined },
            by: [carveOut],
          },
        ],
      },
      runs: [],
      catalogues: fixtures.catalogues,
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const carveOut: ExceptionRecord = { ...files.carveOut, clause: testBody };
    const letFinding: Finding = {
      ...files.loopFinding,
      clause: testBody,
      check: undefined,
      remedy: { fix: "bind it once", form: "a-let" },
    };

    const recordAnswers = recordAnswersOf({
      records: [carveOut],
      governed: { ...NOTHING_GOVERNED, exempted: [{ finding: letFinding, by: [carveOut] }] },
      runs: [],
      catalogues: fixtures.catalogues,
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: carveOut,
          answer: { credit: "findings", checks: [fixtures.rebindingTestBody] },
        },
      ],
    });
  });

  it("fails when a finding names a check its mechanism does not run, which version 2 would never site", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const carveOut: ExceptionRecord = { ...files.carveOut, clause: testBody };
    const eslintFinding: Finding = {
      ...files.loopFinding,
      clause: testBody,
      mechanism: ESLINT,
      check: "rebinding#test-body",
    };

    const recordAnswers = recordAnswersOf({
      records: [carveOut],
      governed: { ...NOTHING_GOVERNED, exempted: [{ finding: eslintFinding, by: [carveOut] }] },
      runs: [],
      catalogues: fixtures.catalogues,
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

  it("fails when a finding's clause belongs to a rule set with no catalogue", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
      records: [files.carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [{ finding: files.loopFinding, by: [files.carveOut] }],
      },
      runs: [],
      catalogues: [],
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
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
      catalogues: fixtures.catalogues,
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

describe("recordAnswersOf answering a file carve-out that exempted no finding", () => {
  it("answers nothing for a carve-out the governance found stale", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
      records: [files.carveOut],
      governed: { ...NOTHING_GOVERNED, stale: [files.carveOut] },
      runs: [],
      catalogues: fixtures.catalogues,
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [{ kind: "file-carve-out", record: files.carveOut, answer: { credit: "nothing" } }],
    });
  });

  it("answers suppression-only with the check of the native suppression a carve-out held up", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
      records: [files.carveOut],
      governed: NOTHING_GOVERNED,
      runs: [
        {
          mechanism: AUDIT,
          nativeExceptions: [files.suppressionInA],
          coverableKinds: ["inline-disable"],
        },
      ],
      catalogues: fixtures.catalogues,
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "file-carve-out",
          record: files.carveOut,
          answer: { credit: "suppression-only", checks: [fixtures.loopKeywordLoops] },
        },
      ],
    });
  });

  it("answers suppression-only with no check when no recordable suppression sits at the carve-out's file", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
      records: [files.carveOut],
      governed: NOTHING_GOVERNED,
      runs: [],
      catalogues: fixtures.catalogues,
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const paths = everyOk({ entries: ["src/a.ts", "src/b.ts"] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [srcA, srcB] = paths.value;
    const files = createFileFixtures({ loops, testBody, file: srcA });

    const elsewhere = { ...files.suppressionInA, file: srcB };

    const recordAnswers = recordAnswersOf({
      records: [files.carveOut],
      governed: NOTHING_GOVERNED,
      runs: [
        { mechanism: AUDIT, nativeExceptions: [elsewhere], coverableKinds: ["inline-disable"] },
      ],
      catalogues: fixtures.catalogues,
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
      records: [files.carveOut],
      governed: {
        ...NOTHING_GOVERNED,
        doublyHeld: [{ clause: loops, file: srcA.value, mechanism: AUDIT }],
      },
      runs: [],
      catalogues: fixtures.catalogues,
    });

    expect(recordAnswers).toEqual({
      outcome: "failed",
      error: { kind: "record-doubly-held", clause: "CD-15#loops", file: "src/a.ts" },
    });
  });
});

describe("recordAnswersOf crediting an authorised location with the findings it exempted", () => {
  it("credits the check a finding names, and no other check of the clause", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
      records: [files.authorisedOnLoops],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [{ finding: files.loopFinding, by: [files.authorisedOnLoops] }],
      },
      runs: [],
      catalogues: fixtures.catalogues,
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          record: files.authorisedOnLoops,
          answer: { reach: "answered-checks", checks: [fixtures.loopKeywordLoops] },
        },
      ],
    });
  });

  it("credits each check of the findings it exempted, in the order the findings came", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const forLoop: Finding = {
      ...files.loopFinding,
      clause: testBody,
      check: "loop-keyword#test-body",
    };
    const rebinding: Finding = {
      ...files.loopFinding,
      clause: testBody,
      check: "rebinding#test-body",
    };

    const recordAnswers = recordAnswersOf({
      records: [files.authorised],
      governed: {
        ...NOTHING_GOVERNED,
        exempted: [
          { finding: forLoop, by: [files.authorised] },
          { finding: rebinding, by: [files.authorised] },
        ],
      },
      runs: [],
      catalogues: fixtures.catalogues,
    });

    expect(recordAnswers).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "authorised-location",
          record: files.authorised,
          answer: {
            reach: "answered-checks",
            checks: [fixtures.loopKeywordTestBody, fixtures.rebindingTestBody],
          },
        },
      ],
    });
  });

  it("keeps the whole clause for a location that exempted no finding, stale or held up by a native suppression", () => {
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const staleAnswers = recordAnswersOf({
      records: [files.authorised],
      governed: { ...NOTHING_GOVERNED, stale: [files.authorised] },
      runs: [],
      catalogues: fixtures.catalogues,
    });
    const unusedAnswers = recordAnswersOf({
      records: [files.authorised],
      governed: NOTHING_GOVERNED,
      runs: [],
      catalogues: fixtures.catalogues,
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
    const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const fixtures = createSettingsCatalogue({ loops, testBody, layering });
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const files = createFileFixtures({ loops, testBody, file: srcA.value });

    const recordAnswers = recordAnswersOf({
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
      catalogues: fixtures.catalogues,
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

describe("recordAnswersOf over every record of the file", () => {
  it.each<{ readonly whyChain: VersionOneWhyChain }>([
    {
      whyChain: {
        whys: [
          {
            why: "Why does the audit refuse tracker ids in carve-out names?",
            because:
              "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
            evidence: "tools/audit/name-matcher.ts:14",
          },
          {
            why: "Why does the name matcher accept only lowercase slugs?",
            because:
              "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
            evidence: "tools/git/branch-name.ts:8",
          },
          {
            why: "Why was the matcher copied from the branch-name validator?",
            because:
              "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
            evidence: "PR #212, merged 2026-07-02",
          },
          {
            why: "Why did no shared slug type exist when the audit landed?",
            because:
              "The values package that now holds RepoPath was split out two months after the audit.",
            evidence: "packages/values/package.json:3",
          },
          {
            why: "Why was the values package split out after the audit?",
            because:
              "The split waited on the monorepo move, which left older tools on their own patterns.",
            evidence: "docs/decisions/0007-monorepo.md:21",
          },
        ],
        rootCause:
          "Older tools still carry patterns written before the monorepo move gave them shared value types.",
        rootCheck:
          "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
        readback:
          "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
        owner: "capture 01a0b421",
      },
    },
  ])(
    "answers each file carve-out and authorised location, in the order the records were given, and leaves a clause-wide carve-out out",
    ({ whyChain }) => {
      const addresses = everyOk({ entries: SETTINGS_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [loops, testBody, layering] = addresses.value;
      const fixtures = createSettingsCatalogue({ loops, testBody, layering });
      const paths = everyOk({
        entries: ["src/a.ts", "src/b.ts"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [srcA, srcB] = paths.value;
      const files = createFileFixtures({ loops, testBody, file: srcA });

      const second: ExceptionRecord = { ...files.carveOut, file: srcB };
      const clauseWide: ExceptionRecord = {
        kind: "clause-wide-carve-out",
        clause: loops,
        mechanism: AUDIT,
        reason: "generated",
        whyChain,
      };

      const recordAnswers = recordAnswersOf({
        records: [files.authorised, files.carveOut, clauseWide, second],
        governed: { ...NOTHING_GOVERNED, stale: [files.carveOut, second] },
        runs: [],
        catalogues: fixtures.catalogues,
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
    },
  );
});

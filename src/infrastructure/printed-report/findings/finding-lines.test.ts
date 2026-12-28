import { assert, describe, expect, it, vi } from "vitest";

import type { ShownPathOf } from "../../../application/ports/installation/shown-path-of.ts";
import type { CheckFinding } from "../../../domain/finding/governance.ts";
import {
  createCheckEngines,
  createRuleContent,
  type HeldCheck,
} from "../../../domain/language-layer/rule-content.ts";
import type {
  Case,
  Check,
  CheckAddress,
  Engine,
  Pointed,
  Principle,
  Recipe,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  AuthorisedLocation,
  Debt,
  PlacedRecord,
  SymptomReach,
} from "../../../domain/records/hone-records/hone-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { createTeamRuleSet, TOOL_RULE_SET } from "../../../domain/rule-set/rule-set-facts.ts";
import {
  mapAnsweredToLine,
  mapCheckToLine,
  editionLine,
  mapForfeitureToLine,
  mapFindingToLine,
  mapHeldExceptionToLine,
  mapCheckToNotRunLine,
  mapExceptionToUnrecordedLine,
} from "./finding-lines.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

const WALKER_NAME = "walker" as const;

const ESLINT = "eslint" as const;

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const TESTS_ARE_OURS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "tests-are-ours",
  title: "Tests are ours",
};

const AT_A_BOUNDARY: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "external-behaviour-sits-at-a-boundary",
  title: "External behaviour sits at a boundary",
};

const ONE_PLACE_DECIDES: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "one-place-decides",
  title: "One place decides",
};

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
};

const PORTS_DECLARED_INSIDE: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "ports-declared-inside",
  title: "Ports declared inside",
  principle: AT_A_BOUNDARY,
  standing: "accepted",
};

const WRITTEN_OUT_ANSWERS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "written-out-answers",
  title: "Written-out answers",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const STRAIGHT_THROUGH_TESTS: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "straight-through-tests",
  title: "Straight-through tests",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DECLARED_NOT_ASSERTED: Rule = {
  ruleSet: TOOL_RULE_SET,
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const NEEDS_THE_CURRENT_TIME: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
  title: "Needs the current time, a random value, a new id or an outside ordering",
  standing: "accepted",
  owes: [{ kind: "principle", principle: AT_A_BOUNDARY }],
};

const DOES_ONE_JOB: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
};

const CHECKS_A_VALUE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "checks-a-value-that-may-be-one-of-several-outcomes",
  title: "Checks a value that may be one of several outcomes",
  standing: "accepted",
  owes: [{ kind: "principle", principle: TESTS_ARE_OURS }],
};

const OWED_DECLARED_NOT_ASSERTED: Pointed = { kind: "rule", rule: DECLARED_NOT_ASSERTED };

const GIVES_A_VALUE_ITS_TYPE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [OWED_DECLARED_NOT_ASSERTED],
};

const WORLD_VALUES_THROUGH_A_PORT: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "world-values-through-a-port",
  title: "World values through a port",
  standing: "accepted",
  reason: { text: "the world reaches a unit through a port", standing: "accepted" },
};

const ASSERT_TO_NARROW: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "assert-to-narrow",
  title: "Assert to narrow",
  standing: "accepted",
  reason: { text: "it narrows the type", standing: "accepted" },
};

const IT_EACH_OVER_TYPED_ROWS: Recipe = {
  ruleSet: TOOL_RULE_SET,
  name: "it-each-over-typed-rows",
  title: "it.each over typed rows",
  standing: "accepted",
  reason: { text: "each row is a case", standing: "accepted" },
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

const DATE_USED_DIRECTLY: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "date-used-directly",
  sourceFile: "node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md",
  title: "Date used directly",
  seen: "Any use of `Date` outside the places that handle dates.",
  mayIndicate: [
    {
      case: NEEDS_THE_CURRENT_TIME,
      points: [
        { kind: "rule", rule: PORTS_DECLARED_INSIDE },
        { kind: "rule", rule: WRITTEN_OUT_ANSWERS },
      ],
    },
    { case: DOES_ONE_JOB, points: [{ kind: "rule", rule: DOER_OR_ORCHESTRATOR }] },
  ],
  breachUsuallySits: "in the unit that should be passed the time, often a doer doing two jobs",
  recipes: [WORLD_VALUES_THROUGH_A_PORT],
  correctUses: [
    {
      situation: "correct use",
      kind: AUTHORISED_LOCATION_KIND,
      at: "on the clock adapter",
      binds: [],
    },
  ],
};

const BRANCH_IN_A_TEST: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "branch-in-a-test",
  sourceFile: "node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test.md",
  title: "Branch in a test",
  seen: "`if` in a test file.",
  mayIndicate: [
    {
      case: CHECKS_A_VALUE,
      points: [
        { kind: "rule", rule: STRAIGHT_THROUGH_TESTS },
        { kind: "principle", principle: NO_HIDDEN_EFFECTS },
      ],
    },
  ],
  breachUsuallySits:
    "in the unit's output type, where optional or loose shapes force the test to branch",
  recipes: [ASSERT_TO_NARROW, IT_EACH_OVER_TYPED_ROWS],
  correctUses: [],
};

const CLAIMED_TYPE: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "claimed-type",
  sourceFile: "node_modules/@hailstails/hone/rules/typescript/symptoms/claimed-type.md",
  title: "Claimed type",
  seen: "A cast.",
  mayIndicate: [
    {
      case: GIVES_A_VALUE_ITS_TYPE,
      situation: "or needs it narrower",
      points: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
    },
  ],
  breachUsuallySits: "at the producer",
  recipes: [],
  correctUses: [
    {
      situation: "a schema proves the type",
      kind: AUTHORISED_LOCATION_KIND,
      binds: [],
    },
  ],
};

const CLOCK_CHECK: Check = {
  name: "clock-sources",
  symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
  page: "date-used-directly/clock-sources.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
};

const TEST_BODY_CHECK: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
  page: "branch-in-a-test/test-body.md",
  engines: [WALKER],
  forms: [{ name: "branching-with-if", fix: "write one test per case, or one it.each table" }],
  findingSpecifics: [],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const REPORT_CATALOGUE: SymptomCatalogue = {
  principles: [TESTS_ARE_OURS, AT_A_BOUNDARY, ONE_PLACE_DECIDES, NO_HIDDEN_EFFECTS],
  rules: [
    PORTS_DECLARED_INSIDE,
    WRITTEN_OUT_ANSWERS,
    DOER_OR_ORCHESTRATOR,
    STRAIGHT_THROUGH_TESTS,
    DECLARED_NOT_ASSERTED,
  ],
  cases: [NEEDS_THE_CURRENT_TIME, DOES_ONE_JOB, CHECKS_A_VALUE, GIVES_A_VALUE_ITS_TYPE],
  recipes: [WORLD_VALUES_THROUGH_A_PORT, ASSERT_TO_NARROW, IT_EACH_OVER_TYPED_ROWS],
  recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
  symptoms: [DATE_USED_DIRECTLY, BRANCH_IN_A_TEST, CLAIMED_TYPE],
  reviewOnlyChecks: [],
  checks: [CLOCK_CHECK, TEST_BODY_CHECK, CAST_CHECK],
  namedBans: [{ outsideDependency: "lodash" }],
};

const ORDER_FILE = "src/orders/charge-order.ts";

const TEST_FILE = "src/orders/charge-order.test.ts";

const WEBHOOK_FILE = "src/adapters/stripe-webhook.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const NOTED_LOCATION_FILE = "hone-records/authorised-locations/branch-in-a-test.json";

const CLOCK_LOCATION_FILE = "hone-records/authorised-locations/date-used-directly.json";

const CLOCK_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "date-used-directly#clock-sources",
  engine: WALKER_NAME,
  anchor: { line: 14, column: 0 },
  snippet: "const chargedAt = clock.now();",
} satisfies Omit<CheckFinding, "file">;

const BRANCH_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "branch-in-a-test#test-body",
  engine: WALKER_NAME,
  anchor: { line: 22, column: 2 },
  snippet: "if (result.ok) {\n  return;",
  remedy: {
    form: "branching-with-if",
  },
} satisfies Omit<CheckFinding, "file">;

const TEAM_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "outside-import-past-a-boundary#no-moment",
  engine: ESLINT,
  anchor: { line: 1, column: 0 },
  snippet: "moment()",
} satisfies Omit<CheckFinding, "file">;

const DEBT_RECORD = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const NOTED_TEST_BODY_LOCATION_RECORD = {
  kind: "authorised-location",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
  reach: { reaches: "unknown-check", check: "test-bodies" },
  holding: {
    binding: {},
    held: "carried",
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const HELD_REPORT_CHECKS: readonly HeldCheck[] = [
  { ...CLOCK_CHECK, heldSymptom: DATE_USED_DIRECTLY },
  { ...TEST_BODY_CHECK, heldSymptom: BRANCH_IN_A_TEST },
  { ...CAST_CHECK, heldSymptom: CLAIMED_TYPE },
];

const REPORT_CONTENT = {
  content: createRuleContent({
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
  }),
  engines: createCheckEngines({ catalogues: [{ checks: HELD_REPORT_CHECKS }] }),
};

const NO_ITEMS = {
  principles: [],
  rules: [],
  cases: [],
  recipes: [],
  recordKinds: [],
  symptoms: [],
  reviewOnlyChecks: [],
  checks: [],
  namedBans: [],
};

describe("mapFindingToLine", () => {
  it("leads with the check address and engine, then the place, the snippet and what the symptom may indicate", () => {
    const { content, engines } = REPORT_CONTENT;
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const line = mapFindingToLine({
      content,
      engines,
      finding: { ...CLOCK_FINDING, file: orderFile.value },
      showPage: ({ target }) => target,
    });

    expect(line).toBe(
      "date-used-directly#clock-sources walker src/orders/charge-order.ts:14:0 const chargedAt = clock.now(); symptom: date-used-directly (node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md) may indicate: ports-declared-inside, written-out-answers, doer-or-orchestrator correct uses: authorised-location (correct use) on the clock adapter",
    );
  });

  it("names no page for a symptom read from no file", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
    });
    const { sourceFile, ...heldSymptom } = DATE_USED_DIRECTLY;
    const engines = createCheckEngines({
      catalogues: [
        {
          checks: [{ ...CLOCK_CHECK, heldSymptom }],
        },
      ],
    });

    const line = mapFindingToLine({
      content,
      engines,
      finding: { ...CLOCK_FINDING, file: orderFile.value },
      showPage: ({ target }) => target,
    });

    expect(line).toBe(
      "date-used-directly#clock-sources walker src/orders/charge-order.ts:14:0 const chargedAt = clock.now(); symptom: date-used-directly may indicate: ports-declared-inside, written-out-answers, doer-or-orchestrator correct uses: authorised-location (correct use) on the clock adapter",
    );
  });

  it("names each specific the finding reports after its snippet, so a record can state it as written", () => {
    const { content, engines } = REPORT_CONTENT;
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const castFinding: CheckFinding = {
      ...CLOCK_FINDING,
      file: orderFile.value,
      snippet: "rows as ReadonlyArray<RowShape>",
      specifics: { "target-type": "ReadonlyArray<RowShape>" },
    };

    const line = mapFindingToLine({
      content,
      engines,
      finding: castFinding,
      showPage: ({ target }) => target,
    });

    expect(line).toBe(
      "date-used-directly#clock-sources walker src/orders/charge-order.ts:14:0 rows as ReadonlyArray<RowShape> target-type: ReadonlyArray<RowShape> symptom: date-used-directly (node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md) may indicate: ports-declared-inside, written-out-answers, doer-or-orchestrator correct uses: authorised-location (correct use) on the clock adapter",
    );
  });

  it.each([
    {
      name: "every other file",
      more: 0,
      written:
        "src/orders/charge-order.ts:14:0 /^\\d+$/u target-type: Stamp also written in: src/export/rows.ts, src/sync/rows.ts symptom:",
    },
    {
      name: "the files shown, then how many more",
      more: 41,
      written:
        "src/orders/charge-order.ts:14:0 /^\\d+$/u target-type: Stamp also written in: src/export/rows.ts, src/sync/rows.ts and 41 more symptom:",
    },
  ])(
    "names after its specifics the other files a finding says also write it: $name",
    ({ more, written }) => {
      const { content, engines } = REPORT_CONTENT;
      const paths = {
        orderFile: ORDER_FILE,
        exportFile: "src/export/rows.ts",
        syncFile: "src/sync/rows.ts",
      };
      assert(areRepoPaths(paths));
      const { orderFile, exportFile, syncFile } = paths;
      const restatedFinding: CheckFinding = {
        ...CLOCK_FINDING,
        file: orderFile,
        snippet: "/^\\d+$/u",
        specifics: { "target-type": "Stamp" },
        alsoWrittenIn: { files: [exportFile, syncFile], more },
      };

      const line = mapFindingToLine({
        content,
        engines,
        finding: restatedFinding,
        showPage: ({ target }) => target,
      });

      expect(line).toStrictEqual(expect.stringContaining(written));
    },
  );

  it.each([
    {
      name: "file names",
      judging: { reach: "files", casings: ["PascalCase", "camelCase"] },
      written: "x_y judged by: casing of web, files in PascalCase or camelCase symptom:",
    },
    {
      name: "identifiers",
      judging: {
        reach: "identifiers",
        casings: { constant: ["snake_case"], type: ["PascalCase", "CONSTANT_CASE"] },
      },
      written:
        "x_y judged by: casing of web, constant in snake_case, type in PascalCase or CONSTANT_CASE, any other kind in Hone's default symptom:",
    },
  ] as const)("names the casing entry that judged a finding: $name", ({ judging, written }) => {
    const { content, engines } = REPORT_CONTENT;
    const paths = { file: ORDER_FILE, folder: "web" };
    assert(areRepoPaths(paths));
    const { file, folder } = paths;

    const line = mapFindingToLine({
      content,
      engines,
      finding: { ...CLOCK_FINDING, file, snippet: "x_y", judgedBy: { ...judging, folder } },
      showPage: ({ target }) => target,
    });

    expect(line).toContain(written);
  });

  it("names the test files entry that placed a finding's file, with each value it holds", () => {
    const { content, engines } = REPORT_CONTENT;
    const paths = { file: ORDER_FILE, within: "web" };
    assert(areRepoPaths(paths));
    const { file, within } = paths;

    const line = mapFindingToLine({
      content,
      engines,
      finding: {
        ...CLOCK_FINDING,
        file,
        snippet: "x_y",
        judgedBy: {
          reach: "test-files",
          names: {
            within,
            suffixes: ["check", "proof"],
            folders: ["suites"],
            integrationSuffixes: ["slow", "e2e"],
          },
        },
      },
      showPage: ({ target }) => target,
    });

    expect(line).toContain(
      "x_y judged by: testFiles of web, suffixes check or proof, testFolders suites, integrationSuffixes slow or e2e symptom:",
    );
  });

  it("ends with the form and its check's page, then the fix, when no recipe example answers the form, and keeps a line break in the snippet on one line", () => {
    const { content, engines } = REPORT_CONTENT;
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");

    const line = mapFindingToLine({
      content,
      engines,
      finding: { ...BRANCH_FINDING, file: testFile.value },
      showPage: ({ target }) => target,
    });

    expect(line).toBe(
      "branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; symptom: branch-in-a-test (node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test.md) may indicate: straight-through-tests, no-hidden-effects form: branching-with-if (branch-in-a-test/test-body.md#branching-with-if) fix: write one test per case, or one it.each table",
    );
  });

  it("ends with the form and its check's page and no fix when the check declares no such form", () => {
    const { content, engines } = REPORT_CONTENT;
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const finding = { ...BRANCH_FINDING, file: testFile.value, remedy: { form: "a-switch" } };

    const line = mapFindingToLine({ content, engines, finding, showPage: ({ target }) => target });

    expect(line).toBe(
      "branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; symptom: branch-in-a-test (node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test.md) may indicate: straight-through-tests, no-hidden-effects form: a-switch (branch-in-a-test/test-body.md#a-switch)",
    );
  });

  it("ends with the form and its check's page and no fix when the check holds the form with no fix sentence", () => {
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const unfixedCheck: Check = {
      ...TEST_BODY_CHECK,
      forms: [{ name: "branching-with-if", missing: "fix" }],
    };
    const catalogue = { ...REPORT_CATALOGUE, checks: [CLOCK_CHECK, unfixedCheck, CAST_CHECK] };

    const line = mapFindingToLine({
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
      engines: REPORT_CONTENT.engines,
      finding: { ...BRANCH_FINDING, file: testFile.value },
      showPage: ({ target }) => target,
    });

    expect(line).toBe(
      "branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; symptom: branch-in-a-test (node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test.md) may indicate: straight-through-tests, no-hidden-effects form: branching-with-if (branch-in-a-test/test-body.md#branching-with-if)",
    );
  });

  it("names after a Hone finding's fix each Hone example of its form, and no other form's", () => {
    const remedyCheck: CheckAddress = {
      name: "test-body",
      symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
    };
    const answers = [{ check: remedyCheck, form: "branching-with-if" }];
    const honeRemedyTestBody: Check = {
      ...TEST_BODY_CHECK,
      page: "/installed/rules/typescript/symptoms/branch-in-a-test/test-body.md",
      forms: [
        { name: "a-ternary", fix: "state the value for each case" },
        { name: "branching-with-if", fix: "write one test per case, or one it.each table" },
      ],
    };
    const honeRemedyCatalogue: SymptomCatalogue = {
      ...REPORT_CATALOGUE,
      checks: [honeRemedyTestBody],
      recipes: [
        {
          ...ASSERT_TO_NARROW,
          examples: [
            {
              name: "a-ternary",
              page: "/installed/recipes/a-ternary.md",
              answers: [{ check: remedyCheck, form: "a-ternary" }],
            },
            { name: "an-if", page: "/installed/recipes/an-if.md", answers },
          ],
        },
        {
          ...IT_EACH_OVER_TYPED_ROWS,
          examples: [{ name: "branching", page: "/installed/recipes/branching.md", answers }],
        },
      ],
    };
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const showPage = vi
      .fn<ShownPathOf>()
      .mockReturnValueOnce("shown/symptoms/branch-in-a-test.md")
      .mockReturnValueOnce("shown/symptoms/branch-in-a-test/test-body.md")
      .mockReturnValueOnce("shown/recipes/assert-to-narrow/an-if.md")
      .mockReturnValueOnce("shown/recipes/it-each-over-typed-rows/branching.md");

    const line = mapFindingToLine({
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: honeRemedyCatalogue }],
      }),
      engines: createCheckEngines({
        catalogues: [{ checks: [{ ...honeRemedyTestBody, heldSymptom: BRANCH_IN_A_TEST }] }],
      }),
      finding: { ...BRANCH_FINDING, file: testFile.value },
      showPage,
    });

    expect(showPage.mock.calls).toEqual([
      [{ target: "node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test.md" }],
      [{ target: "/installed/rules/typescript/symptoms/branch-in-a-test/test-body.md" }],
      [{ target: "/installed/recipes/an-if.md" }],
      [{ target: "/installed/recipes/branching.md" }],
    ]);
    expect(line).toBe(
      "branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; symptom: branch-in-a-test (shown/symptoms/branch-in-a-test.md) may indicate: straight-through-tests, no-hidden-effects form: branching-with-if (shown/symptoms/branch-in-a-test/test-body.md#branching-with-if) fix: write one test per case, or one it.each table (shown/recipes/assert-to-narrow/an-if.md, shown/recipes/it-each-over-typed-rows/branching.md)",
    );
  });

  it("names after a Hone finding's fix no team example answering the team's own check of the same name", () => {
    const acmeRuleSet = createRuleSetName("acme");
    assert(acmeRuleSet.outcome === "ok");
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const acme = { name: acmeRuleSet.value };
    const teamSymptom: Symptom = {
      ...BRANCH_IN_A_TEST,
      ruleSet: acme,
      sourceFile: "team-rules/rules/typescript/symptoms/branch-in-a-test.md",
      recipes: [],
    };
    const teamCheck: Check = {
      name: "test-body",
      symptom: { ruleSet: acme, name: "branch-in-a-test" },
      page: "team-rules/rules/typescript/checks/branch-in-a-test/test-body.md",
      engines: [WALKER],
      forms: [{ name: "branching-with-if", fix: "write one test per case, or one it.each table" }],
      findingSpecifics: [],
    };
    const catalogue: SymptomCatalogue = {
      ...REPORT_CATALOGUE,
      symptoms: [BRANCH_IN_A_TEST, teamSymptom],
      checks: [TEST_BODY_CHECK, teamCheck],
      recipes: [
        {
          ...IT_EACH_OVER_TYPED_ROWS,
          ruleSet: acme,
          sourceFile: "team-rules/rules/typescript/recipes/it-each-over-typed-rows.md",
          examples: [
            {
              name: "branching",
              page: "team-rules/rules/typescript/recipes/it-each-over-typed-rows/branching.md",
              answers: [{ check: teamCheck, form: "branching-with-if" }],
            },
          ],
        },
      ],
    };

    const line = mapFindingToLine({
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
      engines: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...TEST_BODY_CHECK, heldSymptom: BRANCH_IN_A_TEST },
              { ...teamCheck, heldSymptom: teamSymptom },
            ],
          },
        ],
      }),
      finding: { ...BRANCH_FINDING, file: testFile.value },
      showPage: ({ target }) => target,
    });

    expect(line).toBe(
      "branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; symptom: branch-in-a-test (node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test.md) may indicate: straight-through-tests, no-hidden-effects form: branching-with-if (branch-in-a-test/test-body.md#branching-with-if) fix: write one test per case, or one it.each table",
    );
  });

  it("names a team finding's symptom and what it may indicate by their owned names, and after its fix the team's example by its own file", () => {
    const acmeSet = createTeamRuleSet({ name: "acme" });
    assert(acmeSet !== undefined);
    const symptom: Symptom = {
      ...BRANCH_IN_A_TEST,
      ruleSet: acmeSet,
      sourceFile: "/repo/team-rules/rules/typescript/symptoms/branch-in-a-test.md",
      mayIndicate: [
        {
          case: { ...CHECKS_A_VALUE, ruleSet: acmeSet },
          points: [
            { kind: "rule", rule: { ...STRAIGHT_THROUGH_TESTS, ruleSet: acmeSet } },
            { kind: "principle", principle: { ...NO_HIDDEN_EFFECTS, ruleSet: acmeSet } },
          ],
        },
      ],
      recipes: [],
    };
    const check: Check = {
      ...TEST_BODY_CHECK,
      symptom: { ruleSet: acmeSet, name: "branch-in-a-test" },
      page: "/repo/team-rules/rules/typescript/checks/branch-in-a-test/test-body.md",
    };
    const answers = [{ check, form: "branching-with-if" }];
    const recipe: Recipe = {
      ...IT_EACH_OVER_TYPED_ROWS,
      ruleSet: acmeSet,
      examples: [{ name: "branching", page: "/repo/team-rules/recipes/branching.md", answers }],
    };
    const catalogue = { ...NO_ITEMS, symptoms: [symptom], checks: [check], recipes: [recipe] };
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const showPage = vi
      .fn<ShownPathOf>()
      .mockReturnValueOnce("team-rules/rules/typescript/symptoms/branch-in-a-test.md")
      .mockReturnValueOnce("team-rules/rules/typescript/checks/branch-in-a-test/test-body.md")
      .mockReturnValueOnce("team-rules/recipes/branching.md");

    const line = mapFindingToLine({
      content: createRuleContent({ catalogues: [{ ruleSet: acmeSet, catalogue }] }),
      engines: createCheckEngines({
        catalogues: [{ checks: [{ ...check, heldSymptom: symptom }] }],
      }),
      finding: { ...BRANCH_FINDING, file: testFile.value, ruleSet: acmeSet },
      showPage,
    });

    expect(showPage.mock.calls).toEqual([
      [{ target: "/repo/team-rules/rules/typescript/symptoms/branch-in-a-test.md" }],
      [{ target: "/repo/team-rules/rules/typescript/checks/branch-in-a-test/test-body.md" }],
      [
        {
          target: "/repo/team-rules/recipes/branching.md",
        },
      ],
    ]);
    expect(line).toBe(
      "acme/branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; symptom: acme/branch-in-a-test (team-rules/rules/typescript/symptoms/branch-in-a-test.md) may indicate: acme/straight-through-tests, acme/no-hidden-effects form: branching-with-if (team-rules/rules/typescript/checks/branch-in-a-test/test-body.md#branching-with-if) fix: write one test per case, or one it.each table (team-rules/recipes/branching.md)",
    );
  });

  it("names no fix when the catalogue has no check for the finding", () => {
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");

    const line = mapFindingToLine({
      content: createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: NO_ITEMS,
          },
        ],
      }),
      engines: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...CLOCK_CHECK, heldSymptom: DATE_USED_DIRECTLY },
              { ...CAST_CHECK, heldSymptom: CLAIMED_TYPE },
            ],
          },
        ],
      }),
      finding: { ...BRANCH_FINDING, file: testFile.value },
      showPage: ({ target }) => target,
    });

    expect(line).toBe(
      "branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return;",
    );
  });

  it.each([
    {
      held: "no correct use, and names none",
      correctUses: [],
      line: "acme/outside-import-past-a-boundary#no-moment eslint src/orders/charge-order.ts:1:0 moment() symptom: acme/outside-import-past-a-boundary (rules/team/symptoms/outside-import-past-a-boundary.md) may indicate: ports-declared-inside, written-out-answers, doer-or-orchestrator",
    },
    {
      held: "two correct uses, and names each by kind and situation, then where it sits when the use says",
      correctUses: [
        {
          situation: "correct use",
          kind: AUTHORISED_LOCATION_KIND,
          at: "on the adapter for dates",
          binds: [],
        },
        { situation: "a vendored copy", kind: AUTHORISED_LOCATION_KIND, binds: [] },
      ],
      line: "acme/outside-import-past-a-boundary#no-moment eslint src/orders/charge-order.ts:1:0 moment() symptom: acme/outside-import-past-a-boundary (rules/team/symptoms/outside-import-past-a-boundary.md) may indicate: ports-declared-inside, written-out-answers, doer-or-orchestrator correct uses: authorised-location (correct use) on the adapter for dates; authorised-location (a vendored copy)",
    },
  ] as const)(
    "uses the team symptom's own page in its finding when the symptom holds $held",
    ({ correctUses, line }) => {
      const acme = createRuleSetName("acme");
      assert(acme.outcome === "ok");
      const orderFile = createRepoPath(ORDER_FILE);
      assert(orderFile.outcome === "ok");
      const symptom: Symptom = {
        name: "outside-import-past-a-boundary",
        ruleSet: { name: acme.value },
        sourceFile: "rules/team/symptoms/outside-import-past-a-boundary.md",
        title: "Outside import past a boundary",
        seen: "A domain unit imports an outside dependency.",
        mayIndicate: DATE_USED_DIRECTLY.mayIndicate,
        breachUsuallySits: "at the boundary",
        recipes: [],
        correctUses,
      };
      const check: Check = {
        name: "no-moment",
        symptom: { ruleSet: { name: acme.value }, name: "outside-import-past-a-boundary" },
        page: "rules/team/checks/no-moment.md",
        engines: [ESLINT_ENGINE],
        forms: [],
        findingSpecifics: [],
      };
      const catalogue: SymptomCatalogue = {
        ...REPORT_CATALOGUE,
        checks: [check],
        symptoms: [symptom],
      };

      const printed = mapFindingToLine({
        content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
        engines: createCheckEngines({
          catalogues: [{ checks: [{ ...check, heldSymptom: symptom }] }],
        }),
        finding: { ...TEAM_FINDING, file: orderFile.value, ruleSet: { name: acme.value } },
        showPage: ({ target }) => target,
      });

      expect(printed).toBe(line);
    },
  );

  it("leads with the check address and engine when the catalogue has no check for the finding, and names no symptom", () => {
    const unsited = {
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: NO_ITEMS }] }),
      engines: createCheckEngines({
        catalogues: [{ checks: HELD_REPORT_CHECKS }],
      }),
    };
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const line = mapFindingToLine({
      ...unsited,
      finding: { ...TEAM_FINDING, file: orderFile.value },
      showPage: ({ target }) => target,
    });

    expect(line).toBe(
      "outside-import-past-a-boundary#no-moment eslint src/orders/charge-order.ts:1:0 moment()",
    );
  });
});

describe("mapAnsweredToLine", () => {
  it("names each record that answers the finding, by its kind, after the finding's place and snippet, and names no correct use", () => {
    const { content, engines } = REPORT_CONTENT;
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const clockLocationFile = createRepoPath(CLOCK_LOCATION_FILE);
    assert(clockLocationFile.outcome === "ok");
    const debt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile.value },
    };
    const clockLocation: PlacedRecord = {
      place: { file: clockLocationFile.value, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: DATE_USED_DIRECTLY,
        reach: { reaches: "one-check", check: CLOCK_CHECK },
        file: orderFile.value,
        holding: {
          binding: {},
          held: "carried",
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };

    const line = mapAnsweredToLine({
      content,
      engines,
      showPage: ({ target }) => target,
      answered: { finding: { ...CLOCK_FINDING, file: orderFile.value }, by: [debt, clockLocation] },
    });

    expect(line).toBe(
      "date-used-directly#clock-sources walker src/orders/charge-order.ts:14:0 const chargedAt = clock.now(); answered by debt answered by authorised-location carried",
    );
  });

  it("names the form and the fix before the records when any answering record is a debt and the check names one, and names no indications", () => {
    const { content, engines } = REPORT_CONTENT;
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/branch-in-a-test.json");
    assert(debtFile.outcome === "ok");
    const locationFile = createRepoPath(NOTED_LOCATION_FILE);
    assert(locationFile.outcome === "ok");
    const notedLocation: PlacedRecord = {
      place: { file: locationFile.value, index: 0 },
      record: { ...NOTED_TEST_BODY_LOCATION_RECORD, file: testFile.value },
    };
    const testBodyDebt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
        reach: WHOLE_SYMPTOM,
        holding: { held: "stated" },
        file: testFile.value,
      },
    };

    const line = mapAnsweredToLine({
      content,
      engines,
      showPage: ({ target }) => target,
      answered: {
        finding: { ...BRANCH_FINDING, file: testFile.value },
        by: [notedLocation, testBodyDebt],
      },
    });

    expect(line).toBe(
      `branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; form: branching-with-if (branch-in-a-test/test-body.md#branching-with-if) fix: write one test per case, or one it.each table answered by authorised-location carried note: the catalogue has no check "test-bodies" of branch-in-a-test answered by debt`,
    );
  });

  it("names no fix when no debt answers the finding", () => {
    const { content, engines } = REPORT_CONTENT;
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const locationFile = createRepoPath(NOTED_LOCATION_FILE);
    assert(locationFile.outcome === "ok");
    const notedLocation: PlacedRecord = {
      place: { file: locationFile.value, index: 0 },
      record: { ...NOTED_TEST_BODY_LOCATION_RECORD, file: testFile.value },
    };

    const line = mapAnsweredToLine({
      content,
      engines,
      showPage: ({ target }) => target,
      answered: { finding: { ...BRANCH_FINDING, file: testFile.value }, by: [notedLocation] },
    });

    expect(line).toBe(
      'branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; answered by authorised-location carried note: the catalogue has no check "test-bodies" of branch-in-a-test',
    );
  });
});

describe("mapHeldExceptionToLine", () => {
  it("prints a held inline disable that names its rule by its check, place and text without fix advice, then names each record that holds it, by its kind", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const clockLocationFile = createRepoPath(CLOCK_LOCATION_FILE);
    assert(clockLocationFile.outcome === "ok");
    const debt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile.value },
    };
    const clockLocation: PlacedRecord = {
      place: { file: clockLocationFile.value, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: DATE_USED_DIRECTLY,
        reach: { reaches: "one-check", check: CLOCK_CHECK },
        file: orderFile.value,
        holding: {
          binding: {},
          held: "carried",
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };

    const line = mapHeldExceptionToLine({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      held: {
        exception: {
          ruleSet: "hone",
          kind: "inline-disable",
          check: "claimed-type#cast-expressions",
          file: webhookFile.value,
          line: 8,
          text: "// eslint-disable-next-line @typescript-eslint/consistent-type-assertions",
          reach: "one-check",
          extent: "lines",
          engine: ESLINT,
        },
        by: [debt, clockLocation],
      },
    });

    expect(line).toBe(
      "claimed-type#cast-expressions eslint inline-disable src/adapters/stripe-webhook.ts:8 // eslint-disable-next-line @typescript-eslint/consistent-type-assertions held by debt held by authorised-location carried",
    );
  });

  it("notes that a held inline disable naming no rule escapes every selected check", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const clockLocationFile = createRepoPath(CLOCK_LOCATION_FILE);
    assert(clockLocationFile.outcome === "ok");
    const debt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile.value },
    };
    const clockLocation: PlacedRecord = {
      place: { file: clockLocationFile.value, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: DATE_USED_DIRECTLY,
        reach: { reaches: "one-check", check: CLOCK_CHECK },
        file: orderFile.value,
        holding: {
          binding: {},
          held: "carried",
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };

    const line = mapHeldExceptionToLine({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      held: {
        exception: {
          ruleSet: "hone",
          kind: "inline-disable",
          check: "claimed-type#cast-expressions",
          file: webhookFile.value,
          line: 8,
          text: "// eslint-disable-next-line",
          reach: "every-selected-check",
          extent: "lines",
          engine: ESLINT,
        },
        by: [debt, clockLocation],
      },
    });

    expect(line).toEqual(
      expect.stringMatching(
        /^claimed-type#cast-expressions eslint inline-disable src\/adapters\/stripe-webhook\.ts:8 \/\/ eslint-disable-next-line .+ held by debt held by authorised-location carried$/u,
      ),
    );
  });
});

describe("the lines that name a check", () => {
  it("prints an edition by its check, engine, the edition that ran and the latest", () => {
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const latest = createEdition("3");
    assert(latest.outcome === "ok");

    const line = editionLine({
      reading: {
        check: CLOCK_CHECK,
        engine: { name: "walker" },
        edition: edition.value,
        latest: latest.value,
      },
    });

    expect(line).toBe("date-used-directly#clock-sources walker edition 2 of 3");
  });

  it.each([
    {
      standing: { standing: "applied" },
      expected: "date-used-directly#clock-sources forfeiture no-new-findings",
    },
    {
      standing: { standing: "replaced", by: "this-run" },
      expected: expect.stringMatching(
        /^date-used-directly#clock-sources forfeiture no-new-findings, .*--forfeiture this-run\b/u,
      ),
    },
    {
      standing: { standing: "left-to-another-run" },
      expected: expect.stringMatching(
        /^date-used-directly#clock-sources forfeiture no-new-findings, .+/u,
      ),
    },
    {
      standing: { standing: "left-to-a-later-change" },
      expected: expect.stringMatching(
        /^date-used-directly#clock-sources forfeiture no-new-findings, .+/u,
      ),
    },
  ] as const)(
    "prints a forfeiture override by its check, the forfeiture it sets and whether this run applied it when $standing.standing",
    ({ standing, expected }) => {
      const line = mapForfeitureToLine({
        reading: { check: CLOCK_CHECK, forfeiture: "no-new-findings", ...standing },
      });

      expect(line).toEqual(expected);
    },
  );

  it("tells an override left to another run apart from one left to a later change", () => {
    const leftToAnotherRun = mapForfeitureToLine({
      reading: {
        check: CLOCK_CHECK,
        forfeiture: "no-new-findings",
        standing: "left-to-another-run",
      },
    });
    const leftToALaterChange = mapForfeitureToLine({
      reading: {
        check: CLOCK_CHECK,
        forfeiture: "no-new-findings",
        standing: "left-to-a-later-change",
      },
    });

    expect(leftToAnotherRun).not.toBe(leftToALaterChange);
  });

  it("prints a check by its address", () => {
    const line = mapCheckToLine({ check: TEST_BODY_CHECK });

    expect(line).toBe("branch-in-a-test#test-body");
  });

  it("prints a check that no engine runs by its address, then why", () => {
    const line = mapCheckToNotRunLine({ check: TEST_BODY_CHECK });

    expect(line).toMatch(/^branch-in-a-test#test-body ./u);
  });
});

describe("mapExceptionToUnrecordedLine", () => {
  it.each([
    {
      name: "an ignore",
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "claimed-type#cast-expressions",
        engine: ESLINT,
      },
      line: "claimed-type#cast-expressions eslint ignore src/adapters/stripe-webhook.ts",
    },
    {
      name: "a config override",
      exception: {
        ruleSet: "hone",
        kind: "config-override",
        check: "claimed-type#cast-expressions",
        engine: ESLINT,
      },
      line: "claimed-type#cast-expressions eslint config-override src/adapters/stripe-webhook.ts",
    },
    {
      name: "an inline disable of one rule",
      exception: {
        ruleSet: "hone",
        kind: "inline-disable",
        check: "claimed-type#cast-expressions",
        line: 4,
        text: "// eslint-disable-next-line no-restricted-syntax",
        reach: "one-check",
        extent: "lines",
        engine: ESLINT,
      },
      line: "claimed-type#cast-expressions eslint inline-disable src/adapters/stripe-webhook.ts:4 // eslint-disable-next-line no-restricted-syntax",
    },
    {
      name: "an inline disable that names no rule",
      exception: {
        ruleSet: "hone",
        kind: "inline-disable",
        check: "claimed-type#cast-expressions",
        line: 4,
        text: "// eslint-disable-next-line",
        reach: "every-selected-check",
        extent: "lines",
        engine: ESLINT,
      },
      line: expect.stringMatching(
        /^claimed-type#cast-expressions eslint inline-disable src\/adapters\/stripe-webhook\.ts:4 \/\/ eslint-disable-next-line ./u,
      ),
    },
    {
      name: "an inline rule config",
      exception: {
        ruleSet: "hone",
        kind: "inline-rule-config",
        check: "claimed-type#cast-expressions",
        line: 1,
        text: "/* eslint no-restricted-syntax: off */",
        engine: ESLINT,
      },
      line: "claimed-type#cast-expressions eslint inline-rule-config src/adapters/stripe-webhook.ts:1 /* eslint no-restricted-syntax: off */",
    },
  ] as const)("prints $name led by the check it suppresses", ({ exception, line: expected }) => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      exception: { ...exception, file: webhookFile.value },
    });

    expect(line).toEqual(expected);
  });

  it("prints a suppression entry by its check, the file it suppresses and the suppressions file", () => {
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const suppressionsFile = createRepoPath("eslint-suppressions.json");
    assert(suppressionsFile.outcome === "ok");

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      exception: {
        ruleSet: "hone",
        kind: "suppression-entry",
        check: "claimed-type#cast-expressions",
        file: webhookFile.value,
        location: suppressionsFile.value,
        engine: ESLINT,
      },
    });

    expect(line).toBe(
      "claimed-type#cast-expressions eslint suppression-entry src/adapters/stripe-webhook.ts eslint-suppressions.json",
    );
  });

  it.each([
    {
      name: "a command-line option that weakens the whole run",
      exception: {
        ruleSet: "hone",
        kind: "command-line-option",
        check: "claimed-type#cast-expressions",
        script: "lint",
        option: "--no-inline-config",
        cause: { kind: "weakens-run" },
        engine: ESLINT,
      },
      line: expect.stringMatching(
        /^claimed-type#cast-expressions eslint command-line-option package\.json lint --no-inline-config \S.+: ./u,
      ),
    },
    {
      name: "a command-line option after another command",
      exception: {
        ruleSet: "hone",
        kind: "command-line-option",
        check: "claimed-type#cast-expressions",
        script: "lint",
        option: "--rule x:off",
        cause: {
          kind: "after-another-command",
          command: "eslint",
          invocation: "eslint --rule x:off .",
        },
        engine: ESLINT,
      },
      line: expect.stringMatching(
        /^claimed-type#cast-expressions eslint command-line-option package\.json lint --rule x:off: .*\beslint\b.*; .*"eslint --rule x:off \."/u,
      ),
    },
    {
      name: "a wrapped command-line option",
      exception: {
        ruleSet: "hone",
        kind: "command-line-option",
        check: "claimed-type#cast-expressions",
        script: "lint",
        option: "--rule x:off",
        cause: { kind: "wrapped", command: "eslint", wrapper: "env" },
        engine: ESLINT,
      },
      line: expect.stringMatching(
        /^claimed-type#cast-expressions eslint command-line-option package\.json lint --rule x:off: .*"env".*\beslint\b/u,
      ),
    },
    {
      name: "a command-line option in a script Hone cannot read",
      exception: {
        ruleSet: "hone",
        kind: "command-line-option",
        check: "claimed-type#cast-expressions",
        script: "lint",
        option: "eslint 'x",
        cause: { kind: "unreadable", command: "eslint" },
        engine: ESLINT,
      },
      line: expect.stringMatching(
        /^claimed-type#cast-expressions eslint command-line-option package\.json lint eslint 'x: .*\beslint\b.*; ./u,
      ),
    },
  ] as const)("prints $name led by the check it suppresses", ({ exception, line: expected }) => {
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      exception: { ...exception, location: packageFile.value },
    });

    expect(line).toEqual(expected);
  });

  it("prints an unregistered suppression by its check address and engine", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "outside-import-past-a-boundary#no-moment",
        file: orderFile.value,
        engine: ESLINT,
      },
    });

    expect(line).toBe(
      "outside-import-past-a-boundary#no-moment eslint ignore src/orders/charge-order.ts",
    );
  });

  it("gives a suppression the line for its check when another check shares the symptom", () => {
    const secondCastCheck: Check = {
      name: "cast-walker",
      symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      page: "claimed-type/cast-walker.md",
      engines: [ESLINT_ENGINE],
      forms: [],
      findingSpecifics: [],
    };
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [{ checks: [CAST_CHECK, secondCastCheck] }] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "claimed-type#cast-walker",
        file: webhookFile.value,
        engine: ESLINT,
      },
    });

    expect(line).toBe("claimed-type#cast-walker eslint ignore src/adapters/stripe-webhook.ts");
  });
});

const STRICTNESS_WEAKENED: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "strictness-weakened",
  sourceFile: "rules/typescript/symptoms/strictness-weakened.md",
  title: "Strictness weakened",
  seen: "A strict flag turned off.",
  mayIndicate: [
    { case: GIVES_A_VALUE_ITS_TYPE, points: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }] },
  ],
  breachUsuallySits: "in a tsconfig.json",
  recipes: [],
  correctUses: [],
};

const STRICT_CHECK: Check = {
  name: "strict",
  symptom: { ruleSet: TOOL_RULE_SET, name: "strictness-weakened" },
  page: "strictness-weakened/strict.md",
  engines: [WALKER],
  forms: [{ name: "unresolved-reference", fix: "point each reference at a config that exists" }],
  findingSpecifics: ["referenced-from"],
};

const UNCHECKED_CHECK: Check = {
  name: "no-unchecked-indexed-access",
  symptom: { ruleSet: TOOL_RULE_SET, name: "strictness-weakened" },
  page: "strictness-weakened/no-unchecked-indexed-access.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: ["referenced-from"],
};

const STRICTNESS_CATALOGUE: SymptomCatalogue = {
  ...REPORT_CATALOGUE,
  symptoms: [STRICTNESS_WEAKENED],
  checks: [STRICT_CHECK, UNCHECKED_CHECK],
};

describe("mapFindingToLine, a finding in a form another check declares", () => {
  it("prints the specific the finding reports, and the form's page, fix and reason from the check that declares it", () => {
    const appConfig = createRepoPath("packages/web/tsconfig.app.json");
    const rootConfig = createRepoPath("packages/web/tsconfig.json");
    const libConfig = createRepoPath("packages/web/tsconfig.lib.json");
    assert(appConfig.outcome === "ok");
    assert(rootConfig.outcome === "ok");
    assert(libConfig.outcome === "ok");
    const finding: CheckFinding = {
      ruleSet: TOOL_RULE_SET,
      check: "strictness-weakened#no-unchecked-indexed-access",
      engine: WALKER_NAME,
      file: appConfig.value,
      anchor: { line: 1, column: 0 },
      snippet: "compilerOptions.noUncheckedIndexedAccess",
      specifics: { "referenced-from": rootConfig.value },
      remedy: {
        unresolved: { kind: "reference-missing", reference: libConfig.value },
      },
    };

    const line = mapFindingToLine({
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: STRICTNESS_CATALOGUE }],
      }),
      engines: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...STRICT_CHECK, heldSymptom: STRICTNESS_WEAKENED },
              { ...UNCHECKED_CHECK, heldSymptom: STRICTNESS_WEAKENED },
            ],
          },
        ],
      }),
      finding,
      showPage: ({ target }) => target,
    });

    expect(line).toBe(
      "strictness-weakened#no-unchecked-indexed-access walker packages/web/tsconfig.app.json:1:0 compilerOptions.noUncheckedIndexedAccess referenced-from: packages/web/tsconfig.json symptom: strictness-weakened (rules/typescript/symptoms/strictness-weakened.md) may indicate: declared-not-asserted form: unresolved-reference (strictness-weakened/strict.md#unresolved-reference) fix: point each reference at a config that exists reason: reference packages/web/tsconfig.lib.json is missing",
    );
  });

  it.each([
    {
      name: "a missing reference",
      reason: { kind: "reference-missing", reference: "./tsconfig.node.json" },
      printed: /\.\/tsconfig\.node\.json\b/u,
    },
    {
      name: "TypeScript's diagnostics, passed through unchanged",
      reason: {
        kind: "config-diagnostic",
        diagnostics: [
          {
            code: 5083,
            message: {
              kind: "parser-text",
              parser: "typescript",
              text: "Cannot read file 'missing.json'.",
            },
          },
          {
            code: 6053,
            message: {
              kind: "parser-text",
              parser: "typescript",
              text: "File '@tsconfig/absent/tsconfig.json' not found.",
            },
          },
        ],
      },
      printed:
        /TS5083 Cannot read file 'missing\.json'\.; TS6053 File '@tsconfig\/absent\/tsconfig\.json' not found\.$/u,
    },
  ] as const)("prints the data of $name on the line", ({ reason, printed }) => {
    const appConfig = createRepoPath("tsconfig.app.json");
    assert(appConfig.outcome === "ok");
    const finding: CheckFinding = {
      ruleSet: TOOL_RULE_SET,
      check: "strictness-weakened#strict",
      engine: WALKER_NAME,
      file: appConfig.value,
      anchor: { line: 1, column: 0 },
      snippet: "compilerOptions.strict",
      remedy: { unresolved: reason },
    };

    const line = mapFindingToLine({
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: STRICTNESS_CATALOGUE }],
      }),
      engines: createCheckEngines({
        catalogues: [{ checks: [{ ...STRICT_CHECK, heldSymptom: STRICTNESS_WEAKENED }] }],
      }),
      finding,
      showPage: ({ target }) => target,
    });

    expect(line).toMatch(printed);
  });

  it("prints every file a reference matches by case, and every config of a cycle", () => {
    const paths = {
      rootConfig: "tsconfig.json",
      spelt: "TSConfig.App.json",
      lower: "tsconfig.app.json",
      upper: "TSCONFIG.APP.JSON",
    };
    assert(areRepoPaths(paths));
    const { rootConfig, spelt, lower, upper } = paths;
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: STRICTNESS_CATALOGUE }],
    });
    const engines = createCheckEngines({
      catalogues: [{ checks: [{ ...STRICT_CHECK, heldSymptom: STRICTNESS_WEAKENED }] }],
    });
    const finding = {
      ruleSet: TOOL_RULE_SET,
      check: "strictness-weakened#strict",
      engine: WALKER_NAME,
      file: rootConfig,
      anchor: { line: 1, column: 0 },
      snippet: "compilerOptions.strict",
    } satisfies Omit<CheckFinding, "remedy">;

    const ambiguous = mapFindingToLine({
      content,
      engines,
      finding: {
        ...finding,
        remedy: {
          unresolved: { kind: "reference-ambiguous", reference: spelt, matches: [lower, upper] },
        },
      },
      showPage: ({ target }) => target,
    });
    const cycle = mapFindingToLine({
      content,
      engines,
      finding: {
        ...finding,
        remedy: {
          unresolved: { kind: "reference-cycle", chain: [rootConfig, lower, rootConfig] },
        },
      },
      showPage: ({ target }) => target,
    });

    expect({ ambiguous, cycle }).toEqual({
      ambiguous: expect.stringMatching(
        /TSConfig\.App\.json\b.*\btsconfig\.app\.json, TSCONFIG\.APP\.JSON\b/u,
      ),
      cycle: expect.stringMatching(/\btsconfig\.json, tsconfig\.app\.json, tsconfig\.json$/u),
    });
  });
});

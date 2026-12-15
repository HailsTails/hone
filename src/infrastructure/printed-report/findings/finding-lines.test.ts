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
  CorrectUse,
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
import type { OverrideStanding } from "../../../domain/report/run-report.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { TeamRuleSet, ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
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

const AUDIT = "walker" as const;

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

const createClockCheck = (request: { readonly clockSources: ClauseAddress }): Check => ({
  name: "clock-sources",
  symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
  page: "date-used-directly/clock-sources.md",
  clause: request.clockSources,
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
});

const createTestBodyCheck = (request: { readonly testBodyLogic: ClauseAddress }): Check => ({
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
  page: "branch-in-a-test/test-body.md",
  clause: request.testBodyLogic,
  engines: [WALKER],
  forms: ["branching-with-if"],
  findingSpecifics: [],
});

const createCastCheck = (request: { readonly castExpressions: ClauseAddress }): Check => ({
  name: "cast-expressions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  clause: request.castExpressions,
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
});

const createReportCatalogue = (request: {
  readonly clockSources: ClauseAddress;
  readonly castExpressions: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
}): SymptomCatalogue => ({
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
  clauses: [
    {
      clause: request.clockSources,
      sight: {
        kind: "one-symptom",
        symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
      },
    },
    {
      clause: request.testBodyLogic,
      sight: {
        kind: "symptom-by-form",
        forms: [
          {
            form: "branching-with-if",
            symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
          },
        ],
      },
    },
    {
      clause: request.castExpressions,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" } },
    },
  ],
  checks: [
    createClockCheck({ clockSources: request.clockSources }),
    createTestBodyCheck({ testBodyLogic: request.testBodyLogic }),
    createCastCheck({ castExpressions: request.castExpressions }),
  ],
  namedBans: [{ outsideDependency: "lodash" }],
});

const ORDER_FILE = "src/orders/charge-order.ts";

const TEST_FILE = "src/orders/charge-order.test.ts";

const WEBHOOK_FILE = "src/adapters/stripe-webhook.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const TEST_BODY_DEBT_FILE = "hone-records/debt/branch-in-a-test.json";

const NOTED_LOCATION_FILE = "hone-records/authorised-locations/branch-in-a-test.json";

const CLOCK_LOCATION_FILE = "hone-records/authorised-locations/date-used-directly.json";

const CLOCK_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "date-used-directly#clock-sources",
  mechanism: AUDIT,
  anchor: { line: 14, column: 0 },
  snippet: "const chargedAt = clock.now();",
} satisfies Omit<CheckFinding, "file">;

const BRANCH_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "branch-in-a-test#test-body",
  mechanism: AUDIT,
  anchor: { line: 22, column: 2 },
  snippet: "if (result.ok) {\n  return;",
  remedy: {
    fix: "write one test per case, or one it.each table",
    form: "branching-with-if",
  },
} satisfies Omit<CheckFinding, "file">;

const createSecondCastCheck = (request: { readonly castExpressions: ClauseAddress }): Check => ({
  name: "cast-walker",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-walker.md",
  clause: request.castExpressions,
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
});

const TEAM_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "outside-import-past-a-boundary#no-moment",
  mechanism: ESLINT,
  anchor: { line: 1, column: 0 },
  snippet: "moment()",
} satisfies Omit<CheckFinding, "file">;

const DEBT_RECORD = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const TEST_BODY_DEBT_RECORD = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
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
    entry: {},
    lacks: ["case", "owes", "whyChain"],
    standing: { judgement: "unjudged", cause: "base-not-measured" },
  },
} satisfies Omit<AuthorisedLocation, "file">;

const createHeldReportChecks = (request: {
  readonly castExpressions: ClauseAddress;
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
}): readonly HeldCheck[] => [
  { ...createClockCheck({ clockSources: request.clockSources }), heldSymptom: DATE_USED_DIRECTLY },
  {
    ...createTestBodyCheck({ testBodyLogic: request.testBodyLogic }),
    heldSymptom: BRANCH_IN_A_TEST,
  },
  { ...createCastCheck({ castExpressions: request.castExpressions }), heldSymptom: CLAIMED_TYPE },
];

const createContent = (request: {
  readonly castExpressions: ClauseAddress;
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
}) => ({
  content: createRuleContent({
    catalogues: [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: createReportCatalogue({
          clockSources: request.clockSources,
          castExpressions: request.castExpressions,
          testBodyLogic: request.testBodyLogic,
        }),
      },
    ],
  }),
  engines: createCheckEngines({
    catalogues: [
      {
        checks: createHeldReportChecks({
          castExpressions: request.castExpressions,
          clockSources: request.clockSources,
          testBodyLogic: request.testBodyLogic,
        }),
      },
    ],
  }),
});

const createUnsitedContent = (request: {
  readonly castExpressions: ClauseAddress;
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
}) => ({
  content: createRuleContent({
    catalogues: [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: { symptoms: [], checks: [], recipes: [], cases: [], namedBans: [] },
      },
    ],
  }),
  engines: createCheckEngines({
    catalogues: [
      {
        checks: createHeldReportChecks({
          castExpressions: request.castExpressions,
          clockSources: request.clockSources,
          testBodyLogic: request.testBodyLogic,
        }),
      },
    ],
  }),
});

const HONE_REMEDY_CHECK: CheckAddress = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
};
const HONE_NARROWING_RECIPE: Recipe = {
  ...ASSERT_TO_NARROW,
  sourceFile: "/installed/rules/typescript/recipes/assert-to-narrow.md",
  examples: [
    { anchor: "a-ternary", answers: [{ check: HONE_REMEDY_CHECK, form: "a-ternary" }] },
    { anchor: "an-if", answers: [{ check: HONE_REMEDY_CHECK, form: "branching-with-if" }] },
  ],
};
const HONE_TYPED_ROWS_RECIPE: Recipe = {
  ...IT_EACH_OVER_TYPED_ROWS,
  sourceFile: "/installed/rules/typescript/recipes/it-each-over-typed-rows.md",
  examples: [
    { anchor: "branching", answers: [{ check: HONE_REMEDY_CHECK, form: "branching-with-if" }] },
  ],
};
const createHoneRemedyTestBody = (request: { readonly testBodyLogic: ClauseAddress }): Check => ({
  ...createTestBodyCheck({ testBodyLogic: request.testBodyLogic }),
  page: "/installed/rules/typescript/symptoms/branch-in-a-test/test-body.md",
  forms: ["a-ternary", "branching-with-if"],
});
const createHoneRemedyCatalogue = (request: {
  readonly clockSources: ClauseAddress;
  readonly castExpressions: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
}): SymptomCatalogue => ({
  ...createReportCatalogue({
    clockSources: request.clockSources,
    castExpressions: request.castExpressions,
    testBodyLogic: request.testBodyLogic,
  }),
  checks: [createHoneRemedyTestBody({ testBodyLogic: request.testBodyLogic })],
  recipes: [HONE_NARROWING_RECIPE, HONE_TYPED_ROWS_RECIPE],
});

const createAcmeRemedySymptom = (request: { readonly acme: TeamRuleSet }): Symptom => ({
  ...BRANCH_IN_A_TEST,
  ruleSet: request.acme,
  sourceFile: "/repo/team-rules/rules/typescript/symptoms/branch-in-a-test.md",
  mayIndicate: [
    {
      case: { ...CHECKS_A_VALUE, ruleSet: request.acme },
      points: [
        { kind: "rule", rule: { ...STRAIGHT_THROUGH_TESTS, ruleSet: request.acme } },
        {
          kind: "principle",
          principle: { ...NO_HIDDEN_EFFECTS, ruleSet: request.acme },
        },
      ],
    },
  ],
  recipes: [],
});
const createAcmeRemedyCheck = (request: { readonly acme: TeamRuleSet }): Check => ({
  name: "test-body",
  symptom: { ruleSet: request.acme, name: "branch-in-a-test" },
  page: "/repo/team-rules/rules/typescript/checks/branch-in-a-test/test-body.md",
  engines: [WALKER],
  forms: ["branching-with-if"],
  findingSpecifics: [],
});
const createAcmeRemedyRecipe = (request: { readonly acme: TeamRuleSet }): Recipe => ({
  ...IT_EACH_OVER_TYPED_ROWS,
  ruleSet: request.acme,
  sourceFile: "/repo/team-rules/rules/typescript/recipes/it-each-over-typed-rows.md",
  examples: [
    {
      anchor: "branching",
      answers: [
        {
          check: {
            name: "test-body",
            symptom: { ruleSet: request.acme, name: "branch-in-a-test" },
          },
          form: "branching-with-if",
        },
      ],
    },
  ],
});

const createAcmeRemedyCatalogue = (request: {
  readonly acme: TeamRuleSet;
  readonly clockSources: ClauseAddress;
  readonly castExpressions: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
}): SymptomCatalogue => ({
  ...createReportCatalogue({
    clockSources: request.clockSources,
    castExpressions: request.castExpressions,
    testBodyLogic: request.testBodyLogic,
  }),
  symptoms: [createAcmeRemedySymptom({ acme: request.acme })],
  checks: [createAcmeRemedyCheck({ acme: request.acme })],
  recipes: [createAcmeRemedyRecipe({ acme: request.acme })],
});

const createTeamTypedRowsRecipe = (request: { readonly acme: TeamRuleSet }): Recipe => ({
  ...IT_EACH_OVER_TYPED_ROWS,
  ruleSet: request.acme,
  sourceFile: "team-rules/rules/typescript/recipes/it-each-over-typed-rows.md",
  examples: [
    {
      anchor: "branching",
      answers: [
        {
          check: {
            name: "test-body",
            symptom: { ruleSet: request.acme, name: "branch-in-a-test" },
          },
          form: "branching-with-if",
        },
      ],
    },
  ],
});

const FINDING_ADDRESSES = [
  "CD-17#clock-sources",
  "CD-2#cast-expressions",
  "CD-27#test-body-logic",
] as const;

describe("mapFindingToLine", () => {
  it("leads with the check address and engine, then the place, the snippet and what the symptom may indicate", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const { content, engines } = createContent({ castExpressions, clockSources, testBodyLogic });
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
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const clockCheck = createClockCheck({ clockSources });
    const reportCatalogue = createReportCatalogue({ clockSources, castExpressions, testBodyLogic });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const content = createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
    });
    const engines = createCheckEngines({
      catalogues: [
        {
          checks: [
            { ...clockCheck, heldSymptom: { ...DATE_USED_DIRECTLY, sourceFile: undefined } },
          ],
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
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const { content, engines } = createContent({ castExpressions, clockSources, testBodyLogic });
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

  it("ends with the form and its check's page, then the fix, when no recipe example answers the form, and keeps a line break in the snippet on one line", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const { content, engines } = createContent({ castExpressions, clockSources, testBodyLogic });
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

  it("names after a Hone finding's fix each Hone example of its form, and no other form's", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const honeRemedyTestBody = createHoneRemedyTestBody({ testBodyLogic });
    const honeRemedyCatalogue = createHoneRemedyCatalogue({
      clockSources,
      castExpressions,
      testBodyLogic,
    });
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const showPage = vi
      .fn<ShownPathOf>()
      .mockReturnValueOnce(
        "node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test.md",
      )
      .mockReturnValueOnce(
        "node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test/test-body.md",
      )
      .mockReturnValueOnce(
        "node_modules/@hailstails/hone/rules/typescript/recipes/assert-to-narrow.md",
      )
      .mockReturnValueOnce(
        "node_modules/@hailstails/hone/rules/typescript/recipes/it-each-over-typed-rows.md",
      );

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
      [{ target: "/installed/rules/typescript/recipes/assert-to-narrow.md" }],
      [{ target: "/installed/rules/typescript/recipes/it-each-over-typed-rows.md" }],
    ]);
    expect(line).toBe(
      "branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; symptom: branch-in-a-test (node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test.md) may indicate: straight-through-tests, no-hidden-effects form: branching-with-if (node_modules/@hailstails/hone/rules/typescript/symptoms/branch-in-a-test/test-body.md#branching-with-if) fix: write one test per case, or one it.each table (node_modules/@hailstails/hone/rules/typescript/recipes/assert-to-narrow.md#an-if, node_modules/@hailstails/hone/rules/typescript/recipes/it-each-over-typed-rows.md#branching)",
    );
  });

  it("names after a Hone finding's fix no team example answering the team's own check of the same name", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const testBodyCheck = createTestBodyCheck({ testBodyLogic });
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
      forms: ["branching-with-if"],
      findingSpecifics: [],
    };
    const catalogue: SymptomCatalogue = {
      ...createReportCatalogue({ clockSources, castExpressions, testBodyLogic }),
      symptoms: [BRANCH_IN_A_TEST, teamSymptom],
      checks: [testBodyCheck, teamCheck],
      recipes: [createTeamTypedRowsRecipe({ acme })],
    };

    const line = mapFindingToLine({
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
      engines: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...testBodyCheck, heldSymptom: BRANCH_IN_A_TEST },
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
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const acmeRemedySymptom = createAcmeRemedySymptom({ acme: { name: acme.value } });
    const acmeRemedyCheck = createAcmeRemedyCheck({ acme: { name: acme.value } });
    const acmeRemedyCatalogue = createAcmeRemedyCatalogue({
      acme: { name: acme.value },
      clockSources,
      castExpressions,
      testBodyLogic,
    });
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");
    const showPage = vi
      .fn<ShownPathOf>()
      .mockReturnValueOnce("team-rules/rules/typescript/symptoms/branch-in-a-test.md")
      .mockReturnValueOnce("team-rules/rules/typescript/checks/branch-in-a-test/test-body.md")
      .mockReturnValueOnce("team-rules/rules/typescript/recipes/it-each-over-typed-rows.md");

    const line = mapFindingToLine({
      content: createRuleContent({
        catalogues: [{ ruleSet: { name: acme.value }, catalogue: acmeRemedyCatalogue }],
      }),
      engines: createCheckEngines({
        catalogues: [{ checks: [{ ...acmeRemedyCheck, heldSymptom: acmeRemedySymptom }] }],
      }),
      finding: { ...BRANCH_FINDING, file: testFile.value, ruleSet: { name: acme.value } },
      showPage,
    });

    expect(showPage.mock.calls).toEqual([
      [{ target: "/repo/team-rules/rules/typescript/symptoms/branch-in-a-test.md" }],
      [{ target: "/repo/team-rules/rules/typescript/checks/branch-in-a-test/test-body.md" }],
      [{ target: "/repo/team-rules/rules/typescript/recipes/it-each-over-typed-rows.md" }],
    ]);
    expect(line).toBe(
      "acme/branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; symptom: acme/branch-in-a-test (team-rules/rules/typescript/symptoms/branch-in-a-test.md) may indicate: acme/straight-through-tests, acme/no-hidden-effects form: branching-with-if (team-rules/rules/typescript/checks/branch-in-a-test/test-body.md#branching-with-if) fix: write one test per case, or one it.each table (team-rules/rules/typescript/recipes/it-each-over-typed-rows.md#branching)",
    );
  });

  it("names no fix when the catalogue has no check for the finding", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions] = addresses.value;
    const clockCheck = createClockCheck({ clockSources });
    const castCheck = createCastCheck({ castExpressions });
    const testFile = createRepoPath(TEST_FILE);
    assert(testFile.outcome === "ok");

    const line = mapFindingToLine({
      content: createRuleContent({
        catalogues: [
          {
            ruleSet: TOOL_RULE_SET,
            catalogue: { symptoms: [], checks: [], recipes: [], cases: [], namedBans: [] },
          },
        ],
      }),
      engines: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...clockCheck, heldSymptom: DATE_USED_DIRECTLY },
              { ...castCheck, heldSymptom: CLAIMED_TYPE },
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

  it.each<{
    readonly held: string;
    readonly correctUses: readonly CorrectUse[];
    readonly line: string;
  }>([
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
  ])(
    "uses the team symptom's own page in its finding when the symptom holds $held",
    ({ correctUses, line }) => {
      const acme = createRuleSetName("acme");
      assert(acme.outcome === "ok");
      const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [clockSources, castExpressions, testBodyLogic] = addresses.value;
      const reportCatalogue = createReportCatalogue({
        clockSources,
        castExpressions,
        testBodyLogic,
      });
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
        ...reportCatalogue,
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

  it("leads with the check address and mechanism when the catalogue has no check for the finding, and names no symptom", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const unsited = createUnsitedContent({ castExpressions, clockSources, testBodyLogic });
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
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const clockCheck = createClockCheck({ clockSources });
    const { content, engines } = createContent({ castExpressions, clockSources, testBodyLogic });
    const paths = everyOk({
      entries: [ORDER_FILE, WEBHOOK_FILE, DEBT_FILE, CLOCK_LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, webhookFile, debtFile, clockLocationFile] = paths.value;
    const debt: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile },
    };
    const clockLocation: PlacedRecord = {
      place: { file: clockLocationFile, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: DATE_USED_DIRECTLY,
        reach: { reaches: "one-check", check: clockCheck },
        file: orderFile,
        holding: {
          binding: {},
          held: "carried",
          entry: {},
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };

    const line = mapAnsweredToLine({
      content,
      engines,
      showPage: ({ target }) => target,
      answered: { finding: { ...CLOCK_FINDING, file: orderFile }, by: [debt, clockLocation] },
    });

    expect(line).toBe(
      "date-used-directly#clock-sources walker src/orders/charge-order.ts:14:0 const chargedAt = clock.now(); answered by debt answered by authorised-location carried",
    );
  });

  it("names the form and the fix before the records when any answering record is a debt and the check names one, and names no indications", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const { content, engines } = createContent({ castExpressions, clockSources, testBodyLogic });
    const paths = everyOk({
      entries: [TEST_FILE, TEST_BODY_DEBT_FILE, NOTED_LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [testFile, debtFile, locationFile] = paths.value;
    const notedLocation: PlacedRecord = {
      place: { file: locationFile, index: 0 },
      record: { ...NOTED_TEST_BODY_LOCATION_RECORD, file: testFile },
    };
    const testBodyDebt: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: { ...TEST_BODY_DEBT_RECORD, file: testFile },
    };

    const line = mapAnsweredToLine({
      content,
      engines,
      showPage: ({ target }) => target,
      answered: {
        finding: { ...BRANCH_FINDING, file: testFile },
        by: [notedLocation, testBodyDebt],
      },
    });

    expect(line).toBe(
      `branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; form: branching-with-if (branch-in-a-test/test-body.md#branching-with-if) fix: write one test per case, or one it.each table answered by authorised-location carried note: the catalogue has no check "test-bodies" of branch-in-a-test answered by debt`,
    );
  });

  it("names no fix when no debt answers the finding", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const { content, engines } = createContent({ castExpressions, clockSources, testBodyLogic });
    const paths = everyOk({
      entries: [TEST_FILE, NOTED_LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [testFile, locationFile] = paths.value;
    const notedLocation: PlacedRecord = {
      place: { file: locationFile, index: 0 },
      record: { ...NOTED_TEST_BODY_LOCATION_RECORD, file: testFile },
    };

    const line = mapAnsweredToLine({
      content,
      engines,
      showPage: ({ target }) => target,
      answered: { finding: { ...BRANCH_FINDING, file: testFile }, by: [notedLocation] },
    });

    expect(line).toBe(
      'branch-in-a-test#test-body walker src/orders/charge-order.test.ts:22:2 if (result.ok) {\\n  return; answered by authorised-location carried note: the catalogue has no check "test-bodies" of branch-in-a-test',
    );
  });
});

describe("mapHeldExceptionToLine", () => {
  it("prints a held inline disable that names its rule by its check, place and text without fix advice, then names each record that holds it, by its kind", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const clockCheck = createClockCheck({ clockSources });
    const reportCatalogue = createReportCatalogue({ clockSources, castExpressions, testBodyLogic });
    const paths = everyOk({
      entries: [ORDER_FILE, WEBHOOK_FILE, DEBT_FILE, CLOCK_LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, webhookFile, debtFile, clockLocationFile] = paths.value;
    const debt: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile },
    };
    const clockLocation: PlacedRecord = {
      place: { file: clockLocationFile, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: DATE_USED_DIRECTLY,
        reach: { reaches: "one-check", check: clockCheck },
        file: orderFile,
        holding: {
          binding: {},
          held: "carried",
          entry: {},
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };

    const line = mapHeldExceptionToLine({
      engines: createCheckEngines({ catalogues: [reportCatalogue] }),
      held: {
        exception: {
          ruleSet: "hone",
          kind: "inline-disable",
          check: "claimed-type#cast-expressions",
          file: webhookFile,
          line: 8,
          text: "// eslint-disable-next-line @typescript-eslint/consistent-type-assertions",
          reach: "one-check",
          extent: "lines",
          mechanism: ESLINT,
        },
        by: [debt, clockLocation],
      },
    });

    expect(line).toBe(
      "claimed-type#cast-expressions eslint inline-disable src/adapters/stripe-webhook.ts:8 // eslint-disable-next-line @typescript-eslint/consistent-type-assertions held by debt held by authorised-location carried",
    );
  });

  it("notes that a held inline disable naming no rule escapes every selected check", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const clockCheck = createClockCheck({ clockSources });
    const reportCatalogue = createReportCatalogue({ clockSources, castExpressions, testBodyLogic });
    const paths = everyOk({
      entries: [ORDER_FILE, WEBHOOK_FILE, DEBT_FILE, CLOCK_LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFile, webhookFile, debtFile, clockLocationFile] = paths.value;
    const debt: PlacedRecord = {
      place: { file: debtFile, index: 0 },
      record: { ...DEBT_RECORD, file: webhookFile },
    };
    const clockLocation: PlacedRecord = {
      place: { file: clockLocationFile, index: 0 },
      record: {
        kind: "authorised-location",
        symptom: DATE_USED_DIRECTLY,
        reach: { reaches: "one-check", check: clockCheck },
        file: orderFile,
        holding: {
          binding: {},
          held: "carried",
          entry: {},
          lacks: ["case", "owes", "whyChain"],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      },
    };

    const line = mapHeldExceptionToLine({
      engines: createCheckEngines({ catalogues: [reportCatalogue] }),
      held: {
        exception: {
          ruleSet: "hone",
          kind: "inline-disable",
          check: "claimed-type#cast-expressions",
          file: webhookFile,
          line: 8,
          text: "// eslint-disable-next-line",
          reach: "every-selected-check",
          extent: "lines",
          mechanism: ESLINT,
        },
        by: [debt, clockLocation],
      },
    });

    expect(line).toBe(
      "claimed-type#cast-expressions eslint inline-disable src/adapters/stripe-webhook.ts:8 // eslint-disable-next-line names no rule and escapes every selected check held by debt held by authorised-location carried",
    );
  });
});

describe("the lines that name a check", () => {
  it("prints an edition by its check, engine, the edition that ran and the latest", () => {
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const clockCheck = createClockCheck({ clockSources: clockSources.value });
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const latest = createEdition("3");
    assert(latest.outcome === "ok");

    const line = editionLine({
      reading: {
        check: clockCheck,
        engine: { name: "walker" },
        edition: edition.value,
        latest: latest.value,
      },
    });

    expect(line).toBe("date-used-directly#clock-sources walker edition 2 of 3");
  });

  it.each<{ readonly standing: OverrideStanding; readonly expected: string }>([
    {
      standing: { standing: "applied" },
      expected: "date-used-directly#clock-sources forfeiture no-new-findings",
    },
    {
      standing: { standing: "replaced", by: "this-run" },
      expected:
        "date-used-directly#clock-sources forfeiture no-new-findings, not applied: --forfeiture this-run replaces every check's override for this run",
    },
    {
      standing: { standing: "left-to-another-run" },
      expected:
        "date-used-directly#clock-sources forfeiture no-new-findings, not applied: this run leaves forfeiture to another run",
    },
    {
      standing: { standing: "left-to-a-later-change" },
      expected:
        "date-used-directly#clock-sources forfeiture no-new-findings, not applied: this run leaves forfeiture to a later change",
    },
  ])(
    "prints a forfeiture override by its check, the forfeiture it sets and whether this run applied it when $standing.standing",
    ({ standing, expected }) => {
      const clockSources = createClauseAddress("CD-17#clock-sources");
      assert(clockSources.outcome === "ok");
      const clockCheck = createClockCheck({ clockSources: clockSources.value });

      const line = mapForfeitureToLine({
        reading: { check: clockCheck, forfeiture: "no-new-findings", ...standing },
      });

      expect(line).toBe(expected);
    },
  );

  it("prints a check by its address", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const testBodyCheck = createTestBodyCheck({ testBodyLogic: testBodyLogic.value });

    const line = mapCheckToLine({ check: testBodyCheck });

    expect(line).toBe("branch-in-a-test#test-body");
  });

  it("prints a check that is adopted and not run as enforced by review", () => {
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const testBodyCheck = createTestBodyCheck({ testBodyLogic: testBodyLogic.value });

    const line = mapCheckToNotRunLine({ check: testBodyCheck });

    expect(line).toBe("branch-in-a-test#test-body adopted, engine not run: enforced by review");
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
        mechanism: ESLINT,
      },
      line: "claimed-type#cast-expressions eslint ignore src/adapters/stripe-webhook.ts",
    },
    {
      name: "a config override",
      exception: {
        ruleSet: "hone",
        kind: "config-override",
        check: "claimed-type#cast-expressions",
        mechanism: ESLINT,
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
        mechanism: ESLINT,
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
        mechanism: ESLINT,
      },
      line: "claimed-type#cast-expressions eslint inline-disable src/adapters/stripe-webhook.ts:4 // eslint-disable-next-line names no rule and escapes every selected check",
    },
    {
      name: "an inline rule config",
      exception: {
        ruleSet: "hone",
        kind: "inline-rule-config",
        check: "claimed-type#cast-expressions",
        line: 1,
        text: "/* eslint no-restricted-syntax: off */",
        mechanism: ESLINT,
      },
      line: "claimed-type#cast-expressions eslint inline-rule-config src/adapters/stripe-webhook.ts:1 /* eslint no-restricted-syntax: off */",
    },
  ] as const)("prints $name led by the check it suppresses", ({ exception, line: expected }) => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const reportCatalogue = createReportCatalogue({ clockSources, castExpressions, testBodyLogic });
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [reportCatalogue] }),
      exception: { ...exception, file: webhookFile.value },
    });

    expect(line).toBe(expected);
  });

  it("prints a suppression entry by its check, the file it suppresses and the suppressions file", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const reportCatalogue = createReportCatalogue({ clockSources, castExpressions, testBodyLogic });
    const paths = everyOk({
      entries: [WEBHOOK_FILE, "eslint-suppressions.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [webhookFile, suppressionsFile] = paths.value;

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [reportCatalogue] }),
      exception: {
        ruleSet: "hone",
        kind: "suppression-entry",
        check: "claimed-type#cast-expressions",
        file: webhookFile,
        location: suppressionsFile,
        mechanism: ESLINT,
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
        mechanism: ESLINT,
      },
      line: "claimed-type#cast-expressions eslint command-line-option package.json lint --no-inline-config weakens the script's whole run, so no record can cover it: remove it from the script",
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
        mechanism: ESLINT,
      },
      line: 'claimed-type#cast-expressions eslint command-line-option package.json lint --rule x:off: eslint is not the first command of its script, so Hone cannot tell what the option does to the files under check; give eslint a script of its own, such as "eslint --rule x:off ."',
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
        mechanism: ESLINT,
      },
      line: 'claimed-type#cast-expressions eslint command-line-option package.json lint --rule x:off: "env" comes before eslint and is neither a package runner nor a NAME=value setting, so Hone cannot tell what the option does to the files under check; put only package runners and NAME=value settings before eslint',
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
        mechanism: ESLINT,
      },
      line: "claimed-type#cast-expressions eslint command-line-option package.json lint eslint 'x: the script uses unreadable shell syntax, so Hone cannot read what the script passes to eslint or tell what that does to the files under check; rewrite the script without that form",
    },
  ] as const)("prints $name led by the check it suppresses", ({ exception, line: expected }) => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const reportCatalogue = createReportCatalogue({ clockSources, castExpressions, testBodyLogic });
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [reportCatalogue] }),
      exception: { ...exception, location: packageFile.value },
    });

    expect(line).toBe(expected);
  });

  it("prints an unregistered suppression by its check address and engine", () => {
    const addresses = everyOk({ entries: FINDING_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, castExpressions, testBodyLogic] = addresses.value;
    const reportCatalogue = createReportCatalogue({ clockSources, castExpressions, testBodyLogic });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [reportCatalogue] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "outside-import-past-a-boundary#no-moment",
        file: orderFile.value,
        mechanism: ESLINT,
      },
    });

    expect(line).toBe(
      "outside-import-past-a-boundary#no-moment eslint ignore src/orders/charge-order.ts",
    );
  });

  it("gives a suppression the line for its check when another check shares the symptom", () => {
    const castExpressions = createClauseAddress("CD-2#cast-expressions");
    assert(castExpressions.outcome === "ok");
    const castCheck = createCastCheck({ castExpressions: castExpressions.value });
    const secondCastCheck = createSecondCastCheck({ castExpressions: castExpressions.value });
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");

    const line = mapExceptionToUnrecordedLine({
      engines: createCheckEngines({ catalogues: [{ checks: [castCheck, secondCastCheck] }] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "claimed-type#cast-walker",
        file: webhookFile.value,
        mechanism: ESLINT,
      },
    });

    expect(line).toBe("claimed-type#cast-walker eslint ignore src/adapters/stripe-webhook.ts");
  });
});

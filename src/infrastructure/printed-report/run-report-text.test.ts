import { assert, describe, expect, it, vi } from "vitest";

import type { AttributedCheckException, CheckFinding } from "../../domain/finding/governance.ts";
import { CHECK_ADDRESS_FORM } from "../../domain/language-layer/check-address-text.ts";
import { createCheckEngines, createRuleContent } from "../../domain/language-layer/rule-content.ts";
import {
  type AuthorisedLocationKind,
  type Case,
  type Check,
  type Engine,
  type Pointed,
  type Principle,
  type Recipe,
  type Rule,
  type Symptom,
  type SymptomCatalogue,
  type UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type {
  AuthorisedLocation,
  Debt,
  PlacedRecord,
  SymptomReach,
} from "../../domain/records/hone-records/hone-record.ts";
import type { WhyChain } from "../../domain/records/why-chain.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import type { VersionTwoReportOutput } from "../../domain/settings/report-output.ts";
import {
  assessmentScopeOf,
  mapRunReportToFailingLines,
  renderRunReportText,
  renderRunSectionsText,
} from "./run-report-text.ts";

const CAUSAL_WHY_CHAIN: WhyChain = {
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
  rootEvidence:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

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
  forms: [
    {
      name: "branching-with-if",
      fix: "The test branches because the unit can return more than one shape. Give each outcome its own test or make the return type express the one outcome callers can rely on.",
    },
  ],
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

const PROJECT_COMMAND = "npm exec --no -- hone project";

const PRUNE_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop";

const ORDER_FILE = "src/orders/charge-order.ts";

const WEBHOOK_FILE = "src/adapters/stripe-webhook.ts";

const AUTHORISED_FILE = "hone-records/authorised-locations/claimed-type.json";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const PROJECTION_FILE = "hone.eslint.mjs";

const CLOCK_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "date-used-directly#clock-sources",
  engine: WALKER_NAME,
  anchor: { line: 14, column: 0 },
  snippet: "clock.now()",
} satisfies Omit<CheckFinding, "file">;

const CAST_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "claimed-type#cast-expressions",
  engine: ESLINT,
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
} satisfies Omit<CheckFinding, "file">;

const DEBT_RECORD = {
  kind: "debt",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: WHOLE_SYMPTOM,
  holding: { held: "stated" },
} satisfies Omit<Debt, "file">;

const NOTED_LOCATION_RECORD = {
  kind: "authorised-location",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  reach: { reaches: "one-check", check: CAST_CHECK },
  holding: {
    binding: {},
    held: "stated",
    owing: {
      matches: "not-the-catalogue",
      note: { kind: "owes-not-owed", case: GIVES_A_VALUE_ITS_TYPE, owes: "written-out-answers" },
    },
    whyChain: CAUSAL_WHY_CHAIN,
  },
} satisfies Omit<AuthorisedLocation, "file">;

const HELD_DISABLE = {
  ruleSet: "hone",
  kind: "inline-disable",
  check: "claimed-type#cast-expressions",
  line: 8,
  text: "// eslint-disable-next-line @typescript-eslint/consistent-type-assertions",
  reach: "one-check",
  extent: "lines",
  engine: ESLINT,
} satisfies Omit<Extract<AttributedCheckException, { readonly kind: "inline-disable" }>, "file">;

const UNRECORDED_IGNORE = {
  ruleSet: "hone",
  kind: "ignore",
  check: "claimed-type#cast-expressions",
  engine: ESLINT,
} satisfies Omit<Extract<AttributedCheckException, { readonly kind: "ignore" }>, "file">;

const MISNAMED_RULE_ID = {
  kind: "version-1-id",
  ruleId: "hone/no-class-authoring",
  line: 3,
  text: "// eslint-disable-next-line hone/no-class-authoring",
  replacedBy: ["hone/authored-class-or-this#class-keyword"],
} satisfies Omit<Extract<RunReport["misnamed"][number], { readonly kind: "version-1-id" }>, "file">;

const EMPTY_REPORT: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
  "not-in-git": [],
  excluded: [],
  fixtures: [],
  "not-adopted": [],
  "not-run": [],
  editions: [],
  forfeitures: [],
  findings: [],
  answered: [],
  held: [],
  available: [],
  stale: [],
  unjudged: [],
  forfeited: [],
  unrecorded: [],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
  misnamed: [],
  paid: [],
  refused: [],
  unmeasured: [],
  "projection-problems": [],
  assessment: [],
  "settings-notes": [],
  "record-notes": [],
  carried: [],
  symptoms: [],
};

const TEXT_SECTIONS = {
  judged: "touched-debt",
  "not-adopted": [
    { name: "cast-expressions", symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" } },
  ],
  "not-run": [{ name: "test-body", symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" } }],
  available: [
    { name: "clock-sources", symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" } },
  ],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
  unmeasured: [{ kind: "forfeiture-unmeasured", base: { state: "not-given" } }],
  assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 2 }],
  "settings-notes": [{ kind: "declared-not-read", key: "layers" }],
  fixtures: [],
  symptoms: [{ ruleSet: TOOL_RULE_SET, name: "date-used-directly" }],
} satisfies Partial<RunReport>;

const createEverySection = (request: {
  readonly edition: Edition;
  readonly latest: Edition;
  readonly order: RepoPath;
  readonly webhook: RepoPath;
  readonly authorised: RepoPath;
  readonly debtFile: RepoPath;
  readonly projection: RepoPath;
  readonly nested: RepoPath;
  readonly excluded: RepoPath;
}): RunReport => {
  const notedLocation: PlacedRecord = {
    place: { file: request.authorised, index: 0 },
    record: { ...NOTED_LOCATION_RECORD, file: request.webhook },
  };
  const debt: PlacedRecord = {
    place: { file: request.debtFile, index: 0 },
    record: { ...DEBT_RECORD, file: request.webhook },
  };
  return {
    ...TEXT_SECTIONS,
    "nested-repositories": [request.nested],
    "not-in-git": [{ kind: "file", path: request.order }],
    excluded: [request.excluded],
    editions: [
      {
        check: CLOCK_CHECK,
        engine: WALKER,
        edition: request.edition,
        latest: request.latest,
      },
    ],
    forfeitures: [
      {
        check: CLOCK_CHECK,
        forfeiture: "no-new-findings",
        standing: "applied",
      },
    ],
    findings: [{ ...CLOCK_FINDING, file: request.order }],
    answered: [{ finding: { ...CAST_FINDING, file: request.webhook }, by: [notedLocation] }],
    held: [{ exception: { ...HELD_DISABLE, file: request.webhook }, by: [notedLocation] }],
    stale: [{ kind: "record", record: { placed: notedLocation, reason: "credited-nothing" } }],
    unjudged: [{ placed: notedLocation, cause: "file-not-measured" }],
    forfeited: [debt],
    unrecorded: [{ ...UNRECORDED_IGNORE, file: request.webhook }],
    misnamed: [{ ...MISNAMED_RULE_ID, file: request.webhook }],
    paid: [{ debt, answeredBy: [notedLocation] }],
    refused: [
      {
        place: { file: request.authorised, index: 1 },
        refusals: [{ kind: "carried-changed-since-base" }],
      },
    ],
    "projection-problems": [
      {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: request.projection,
      },
    ],
    "record-notes": [
      {
        place: notedLocation.place,
        note: NOTED_LOCATION_RECORD.holding.owing.note,
      },
    ],
    carried: [
      {
        place: { file: request.authorised, index: 2 },
        lacks: ["case"],
        standing: { judgement: "established" },
      },
    ],
  };
};

const REPORT_CONTENT = {
  content: createRuleContent({
    catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }],
  }),
  engines: createCheckEngines({
    catalogues: [
      {
        checks: [
          { ...CLOCK_CHECK, heldSymptom: DATE_USED_DIRECTLY },
          { ...TEST_BODY_CHECK, heldSymptom: BRANCH_IN_A_TEST },
          { ...CAST_CHECK, heldSymptom: CLAIMED_TYPE },
        ],
      },
    ],
  }),
};

const renderReport = (request: {
  readonly report: RunReport;
  readonly output: VersionTwoReportOutput;
}): string =>
  renderRunReportText({
    ...request,
    ...REPORT_CONTENT,
    showPage: ({ target }) => target,
    projectCommand: PROJECT_COMMAND,
    pruneCommand: PRUNE_COMMAND,
    base: { measured: "no", base: { state: "not-given" } },
  });

describe("mapRunReportToFailingLines", () => {
  it("gives each failing section's heading and lines, in report order, and nothing of the rest", () => {
    const paths = {
      order: ORDER_FILE,
      webhook: WEBHOOK_FILE,
      authorised: AUTHORISED_FILE,
      debtFile: DEBT_FILE,
      projection: PROJECTION_FILE,
      nested: "packages/web",
      excluded: "dist",
    };
    assert(areRepoPaths(paths));
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const report = createEverySection({
      edition: first.value,
      latest: second.value,
      ...paths,
    });

    const lines = mapRunReportToFailingLines({
      report,
      ...REPORT_CONTENT,
      showPage: () => "shown-page.md",
      projectCommand: "project-command",
      pruneCommand: "prune-command",
    });

    expect(lines).toEqual([
      "findings (1)",
      expect.stringMatching(/^date-used-directly#clock-sources walker .*\bshown-page\.md\b/u),
      "stale (1)",
      expect.stringMatching(/^claimed-type#cast-expressions .*\bprune-command\b/u),
      "forfeited (1)",
      expect.stringMatching(/^claimed-type debt .*\bprune-command\b/u),
      "unrecorded (1)",
      "claimed-type#cast-expressions eslint ignore src/adapters/stripe-webhook.ts",
      "misnamed (1)",
      expect.stringMatching(/^src\/adapters\/stripe-webhook\.ts:3 version-1-id /u),
      "refused (1)",
      "hone-records/authorised-locations/claimed-type.json records[1] carried-changed-since-base",
      "unmeasured (1)",
      expect.stringMatching(/^forfeiture-unmeasured no-base-revision\b/u),
      "projection-problems (1)",
      expect.stringMatching(/^eslint out-of-date: .*\bproject-command\b/u),
    ]);
  });

  it("gives no lines for a run that passes", () => {
    const { content, engines } = REPORT_CONTENT;
    const webhook = createRepoPath(WEBHOOK_FILE);
    assert(webhook.outcome === "ok");
    const authorised = createRepoPath(AUTHORISED_FILE);
    assert(authorised.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhook.value },
    };
    const notedLocation: PlacedRecord = {
      place: { file: authorised.value, index: 0 },
      record: { ...NOTED_LOCATION_RECORD, file: webhook.value },
    };
    const report = { ...EMPTY_REPORT, paid: [{ debt, answeredBy: [notedLocation] }] };

    const lines = mapRunReportToFailingLines({
      report,
      content,
      engines,
      showPage: ({ target }) => target,
      projectCommand: PROJECT_COMMAND,
      pruneCommand: PRUNE_COMMAND,
    });

    expect(lines).toEqual([]);
  });
});

describe("renderRunReportText", () => {
  it("prints only the verdict for a run with nothing to report", () => {
    const text = renderReport({
      report: EMPTY_REPORT,
      output: "full",
    });

    expect(text).toBe("verdict: pass\n");
  });

  it.each(["full", "actionable", "counts", "verdict-only"] as const)(
    "heads the %s output with the branch point the run measured from",
    (output) => {
      const { content, engines } = REPORT_CONTENT;

      const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
      assert(baseCommit.outcome === "ok");
      const text = renderRunReportText({
        report: EMPTY_REPORT,
        output,
        content,
        engines,
        showPage: ({ target }) => target,
        projectCommand: PROJECT_COMMAND,
        pruneCommand: PRUNE_COMMAND,
        base: {
          measured: "yes",
          commit: baseCommit.value,
          provenance: "branch-point",
          target: "origin/main",
        },
      });

      expect(text).toEqual(
        expect.stringMatching(
          /^base: ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e\b.*\borigin\/main\b.*\nverdict: pass\n$/u,
        ),
      );
    },
  );

  const findingLookup = [[{ ...CLOCK_FINDING, file: ORDER_FILE }]];
  const answeredLookup = [[{ ...CAST_FINDING, file: WEBHOOK_FILE }]];

  it.each([
    {
      output: "full",
      expectedLookups: {
        finding: expect.arrayContaining(findingLookup),
        answered: expect.arrayContaining(answeredLookup),
      },
      expected: expect.stringMatching(
        /^excluded \(1\)\ndist\nnested-repositories \(1\)\npackages\/web.+\nnot-in-git \(1\)\nsrc\/orders\/charge-order\.ts\nnot-adopted \(1\)\nclaimed-type#cast-expressions\nnot-run \(1\)\nbranch-in-a-test#test-body.+\neditions \(1\)\ndate-used-directly#clock-sources walker.+\nforfeitures \(1\)\ndate-used-directly#clock-sources forfeiture no-new-findings\nfindings \(1\)\ndate-used-directly#clock-sources walker src\/orders\/charge-order\.ts:14:0 clock\.now\(\) .+\nanswered \(1\)\nclaimed-type#cast-expressions eslint src\/adapters\/stripe-webhook\.ts:4:9 body as Event .+\nheld \(1\)\nclaimed-type#cast-expressions eslint inline-disable src\/adapters\/stripe-webhook\.ts:8 \/\/ eslint-disable-next-line @typescript-eslint\/consistent-type-assertions .+\navailable \(1\)\ndate-used-directly#clock-sources\nstale \(1\)\nclaimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts.+\nunjudged \(1\)\nclaimed-type#cast-expressions file-not-measured: hone-records\/authorised-locations\/claimed-type\.json records\[0\]\nforfeited \(1\)\nclaimed-type debt src\/adapters\/stripe-webhook\.ts.+\nunrecorded \(1\)\nclaimed-type#cast-expressions eslint ignore src\/adapters\/stripe-webhook\.ts\nmisnamed \(1\)\nsrc\/adapters\/stripe-webhook\.ts:3 version-1-id hone\/no-class-authoring .+\npaid \(1\)\nclaimed-type debt src\/adapters\/stripe-webhook\.ts .+\nrefused \(1\)\nhone-records\/authorised-locations\/claimed-type\.json records\[1\] carried-changed-since-base\nunmeasured \(1\)\nforfeiture-unmeasured no-base-revision.+\nassessment \(1\)\nforfeiture elsewhere: 2 debt records.+\nsettings-notes \(1\)\nlayers.+\nrecord-notes \(1\)\nhone-records\/authorised-locations\/claimed-type\.json records\[0\] owes-not-owed.+\ncarried \(1\)\nhone-records\/authorised-locations\/claimed-type\.json records\[2\] established lacks case\nsymptoms \(1\)\ndate-used-directly: Date used directly.+\nprojection-problems \(1\)\neslint out-of-date: hone\.eslint\.mjs.+\brun npm exec --no -- hone project\b.+\nfindings for date-used-directly#clock-sources: 1\nforfeiture elsewhere: 2 debt records .+\nverdict: fail \(partial assessment\)\n$/u,
      ),
    },
    {
      output: "actionable",
      expectedLookups: {
        finding: expect.arrayContaining(findingLookup),
        answered: expect.not.arrayContaining(answeredLookup),
      },
      expected: expect.stringMatching(
        /^findings \(1\)\ndate-used-directly#clock-sources walker src\/orders\/charge-order\.ts:14:0 clock\.now\(\) .+\nstale \(1\)\nclaimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts.+\nforfeited \(1\)\nclaimed-type debt src\/adapters\/stripe-webhook\.ts.+\nunrecorded \(1\)\nclaimed-type#cast-expressions eslint ignore src\/adapters\/stripe-webhook\.ts\nmisnamed \(1\)\nsrc\/adapters\/stripe-webhook\.ts:3 version-1-id hone\/no-class-authoring .+\npaid \(1\)\nclaimed-type debt src\/adapters\/stripe-webhook\.ts .+\nrefused \(1\)\nhone-records\/authorised-locations\/claimed-type\.json records\[1\] carried-changed-since-base\nunmeasured \(1\)\nforfeiture-unmeasured no-base-revision.+\nsymptoms \(1\)\ndate-used-directly: Date used directly.+\nprojection-problems \(1\)\neslint out-of-date: hone\.eslint\.mjs.+\brun npm exec --no -- hone project\b.+\nfindings for date-used-directly#clock-sources: 1\nforfeiture elsewhere: 2 debt records .+\nverdict: fail \(partial assessment\)\n$/u,
      ),
    },
    {
      output: "counts",
      expectedLookups: {
        finding: expect.not.arrayContaining(findingLookup),
        answered: expect.not.arrayContaining(answeredLookup),
      },
      expected: expect.stringMatching(
        /^excluded \(1\) informational\nnested-repositories \(1\) informational\nnot-in-git \(1\) informational\nnot-adopted \(1\) informational\nnot-run \(1\) informational\neditions \(1\) informational\nforfeitures \(1\) informational\nfindings \(1\)\nanswered \(1\) informational\nheld \(1\) informational\navailable \(1\) informational\nstale \(1\)\nunjudged \(1\) informational\nforfeited \(1\)\nunrecorded \(1\)\nmisnamed \(1\)\npaid \(1\) next-step\nrefused \(1\)\nunmeasured \(1\)\nassessment \(1\) informational\nsettings-notes \(1\) informational\nrecord-notes \(1\) informational\ncarried \(1\) informational\nsymptoms \(1\) guidance\nprojection-problems \(1\)\nfindings for date-used-directly#clock-sources: 1\nforfeiture elsewhere: 2 debt records .+\nverdict: fail \(partial assessment\)\n$/u,
      ),
    },
    {
      output: "actionable-with-counts",
      expectedLookups: {
        finding: expect.arrayContaining(findingLookup),
        answered: expect.not.arrayContaining(answeredLookup),
      },
      expected: expect.stringMatching(
        /^excluded \(1\) informational\nnested-repositories \(1\) informational\nnot-in-git \(1\) informational\nnot-adopted \(1\) informational\nnot-run \(1\) informational\neditions \(1\) informational\nforfeitures \(1\) informational\nfindings \(1\)\ndate-used-directly#clock-sources walker src\/orders\/charge-order\.ts:14:0 clock\.now\(\) .+\nanswered \(1\) informational\nheld \(1\) informational\navailable \(1\) informational\nstale \(1\)\nclaimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts.+\nunjudged \(1\) informational\nforfeited \(1\)\nclaimed-type debt src\/adapters\/stripe-webhook\.ts.+\nunrecorded \(1\)\nclaimed-type#cast-expressions eslint ignore src\/adapters\/stripe-webhook\.ts\nmisnamed \(1\)\nsrc\/adapters\/stripe-webhook\.ts:3 version-1-id hone\/no-class-authoring .+\npaid \(1\)\nclaimed-type debt src\/adapters\/stripe-webhook\.ts .+\nrefused \(1\)\nhone-records\/authorised-locations\/claimed-type\.json records\[1\] carried-changed-since-base\nunmeasured \(1\)\nforfeiture-unmeasured no-base-revision.+\nassessment \(1\) informational\nsettings-notes \(1\) informational\nrecord-notes \(1\) informational\ncarried \(1\) informational\nsymptoms \(1\)\ndate-used-directly: Date used directly.+\nprojection-problems \(1\)\neslint out-of-date: hone\.eslint\.mjs.+\brun npm exec --no -- hone project\b.+\nfindings for date-used-directly#clock-sources: 1\nforfeiture elsewhere: 2 debt records .+\nverdict: fail \(partial assessment\)\n$/u,
      ),
    },
    {
      output: "verdict-only",
      expectedLookups: {
        finding: expect.not.arrayContaining(findingLookup),
        answered: expect.not.arrayContaining(answeredLookup),
      },
      expected: expect.stringMatching(
        /^findings for date-used-directly#clock-sources: 1\nforfeiture elsewhere: 2 debt records .+\nverdict: fail \(partial assessment\)\n$/u,
      ),
    },
  ] as const)("prints $output reports", ({ output, expected, expectedLookups }) => {
    const first = createEdition("1");
    assert(first.outcome === "ok");
    const second = createEdition("2");
    assert(second.outcome === "ok");
    const order = createRepoPath(ORDER_FILE);
    assert(order.outcome === "ok");
    const webhook = createRepoPath(WEBHOOK_FILE);
    assert(webhook.outcome === "ok");
    const authorised = createRepoPath(AUTHORISED_FILE);
    assert(authorised.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const projection = createRepoPath(PROJECTION_FILE);
    assert(projection.outcome === "ok");
    const nested = createRepoPath("packages/web");
    assert(nested.outcome === "ok");
    const excluded = createRepoPath("dist");
    assert(excluded.outcome === "ok");
    const report = createEverySection({
      edition: first.value,
      latest: second.value,
      order: order.value,
      webhook: webhook.value,
      authorised: authorised.value,
      debtFile: debtFile.value,
      projection: projection.value,
      nested: nested.value,
      excluded: excluded.value,
    });

    const engines = { ...REPORT_CONTENT.engines };
    using checkOnEngine = vi.spyOn(engines, "checkOnEngine");

    const text = renderRunReportText({
      report,
      output,
      ...REPORT_CONTENT,
      engines,
      showPage: ({ target }) => target,
      projectCommand: PROJECT_COMMAND,
      pruneCommand: PRUNE_COMMAND,
      base: { measured: "no", base: { state: "not-given" } },
    });

    const engineLookups = checkOnEngine.mock.calls;

    expect(text).toEqual(expected);
    expect(engineLookups).toEqual(expectedLookups.finding);
    expect(engineLookups).toEqual(expectedLookups.answered);
  });

  it("passes a run whose answered finding and held inline disable carry a catalogue note, with its notes, carried records and symptoms", () => {
    const webhook = createRepoPath(WEBHOOK_FILE);
    assert(webhook.outcome === "ok");
    const authorised = createRepoPath(AUTHORISED_FILE);
    assert(authorised.outcome === "ok");
    const notedLocation: PlacedRecord = {
      place: { file: authorised.value, index: 0 },
      record: { ...NOTED_LOCATION_RECORD, file: webhook.value },
    };
    const report = {
      ...EMPTY_REPORT,
      answered: [{ finding: { ...CAST_FINDING, file: webhook.value }, by: [notedLocation] }],
      held: [{ exception: { ...HELD_DISABLE, file: webhook.value }, by: [notedLocation] }],
      "settings-notes": TEXT_SECTIONS["settings-notes"],
      carried: [
        {
          place: { file: authorised.value, index: 2 },
          lacks: ["case"],
          standing: { judgement: "established" },
        },
      ],
      symptoms: TEXT_SECTIONS.symptoms,
    } satisfies RunReport;

    const text = renderReport({
      report,
      output: "verdict-only",
    });

    expect(text).toBe("verdict: pass\n");
  });

  it("passes a run that holds debt and carried records as actionable-with-counts, with one line for each", () => {
    const webhook = createRepoPath(WEBHOOK_FILE);
    assert(webhook.outcome === "ok");
    const debt = createRepoPath(DEBT_FILE);
    assert(debt.outcome === "ok");
    const heldDebt: PlacedRecord = {
      place: { file: debt.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhook.value },
    };
    const report = {
      ...EMPTY_REPORT,
      answered: [{ finding: { ...CAST_FINDING, file: webhook.value }, by: [heldDebt] }],
      held: [{ exception: { ...HELD_DISABLE, file: webhook.value }, by: [heldDebt] }],
      carried: [
        {
          place: { file: debt.value, index: 1 },
          lacks: ["case"],
          standing: { judgement: "established" },
        },
        {
          place: { file: debt.value, index: 2 },
          lacks: ["case"],
          standing: { judgement: "established" },
        },
      ],
    } satisfies RunReport;

    const text = renderReport({ report, output: "actionable-with-counts" });

    expect(text).toBe(
      "answered (1) informational\nheld (1) informational\ncarried (2) informational\nverdict: pass\n",
    );
  });

  it("prints a record's catalogue note under record-notes though the record answers no finding, and passes the run", () => {
    const authorised = createRepoPath(AUTHORISED_FILE);
    assert(authorised.outcome === "ok");
    const report = {
      ...EMPTY_REPORT,
      "record-notes": [
        {
          place: { file: authorised.value, index: 0 },
          note: NOTED_LOCATION_RECORD.holding.owing.note,
        },
      ],
    } satisfies RunReport;

    const text = renderReport({
      report,
      output: "full",
    });

    expect(text).toMatch(
      /^record-notes \(1\)\nhone-records\/authorised-locations\/claimed-type\.json records\[0\] owes-not-owed\b.*\bgives-a-value-its-type\b.*"written-out-answers".*\nverdict: pass\n$/u,
    );
  });

  it("passes a run whose only entry is paid debt, and prints it with its next step when it prints failures only", () => {
    const webhook = createRepoPath(WEBHOOK_FILE);
    assert(webhook.outcome === "ok");
    const authorised = createRepoPath(AUTHORISED_FILE);
    assert(authorised.outcome === "ok");
    const debtFile = createRepoPath(DEBT_FILE);
    assert(debtFile.outcome === "ok");
    const debt: PlacedRecord = {
      place: { file: debtFile.value, index: 0 },
      record: { ...DEBT_RECORD, file: webhook.value },
    };
    const notedLocation: PlacedRecord = {
      place: { file: authorised.value, index: 0 },
      record: { ...NOTED_LOCATION_RECORD, file: webhook.value },
    };
    const report = { ...EMPTY_REPORT, paid: [{ debt, answeredBy: [notedLocation] }] };

    const text = renderReport({
      report,
      output: "actionable",
    });

    expect(text).toMatch(
      /^paid \(1\)\nclaimed-type debt src\/adapters\/stripe-webhook\.ts .*\bauthorised-location\b.*\bgives-a-value-its-type\b.*"written-out-answers".*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b.*\nverdict: pass\n$/u,
    );
  });

  it.each([
    {
      partial: { concern: "forfeiture", assessedBy: "elsewhere", debts: 2 },
      expected:
        /^forfeiture elsewhere: 2 debt records .+\nverdict: pass \(partial assessment\)\n$/u,
    },
    {
      partial: { concern: "forfeiture", assessedBy: "later-change", debts: 3 },
      expected:
        /^forfeiture later-change: 3 debt records .+\nverdict: pass \(partial assessment\)\n$/u,
    },
    {
      partial: { concern: "carried-standing", assessedBy: "elsewhere", carried: 4 },
      expected:
        /^carried standing elsewhere: 4 carried records .+\nverdict: pass \(partial assessment\)\n$/u,
    },
  ] as const)(
    "names $partial.concern left to $partial.assessedBy just above a partial verdict",
    ({ partial, expected }) => {
      const text = renderReport({
        report: { ...EMPTY_REPORT, assessment: [partial] },
        output: "verdict-only",
      });

      expect(text).toMatch(expected);
    },
  );

  it("names each part left to another run, in the report's order, above one verdict", () => {
    const text = renderReport({
      report: {
        ...EMPTY_REPORT,
        assessment: [
          { concern: "forfeiture", assessedBy: "elsewhere", debts: 2 },
          { concern: "carried-standing", assessedBy: "elsewhere", carried: 4 },
        ],
      },
      output: "actionable",
    });

    expect(text).toMatch(
      /^forfeiture elsewhere: 2 debt records .+\ncarried standing elsewhere: 4 carried records .+\nverdict: pass \(partial assessment\)\n$/u,
    );
  });

  it.each([
    {
      output: "full",
      expected:
        "excluded (1)\ndist\nfixtures (215)\ntests/fixtures 212\nsrc/basket/__fixtures__ 3\nverdict: pass\n",
    },
    {
      output: "counts",
      expected: "excluded (1) informational\nfixtures (215) informational\nverdict: pass\n",
    },
  ] as const)(
    "counts the files the fixture folders hold in a line of their own, after the excluded paths, with a line per folder as $output output",
    ({ output, expected }) => {
      const dist = createRepoPath("dist");
      assert(dist.outcome === "ok");
      const testsFixtures = createRepoPath("tests/fixtures");
      assert(testsFixtures.outcome === "ok");
      const basketFixtures = createRepoPath("src/basket/__fixtures__");
      assert(basketFixtures.outcome === "ok");

      const text = renderReport({
        report: {
          ...EMPTY_REPORT,
          excluded: [dist.value],
          fixtures: [
            { folder: testsFixtures.value, files: 212 },
            { folder: basketFixtures.value, files: 3 },
          ],
        },
        output,
      });

      expect(text).toBe(expected);
    },
  );

  it("fails a run whose only entry is an exclude entry matching no tracked file, and says how to remove it", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");

    const text = renderReport({
      report: { ...EMPTY_REPORT, stale: [{ kind: "exclude", exclude: dist.value }] },
      output: "full",
    });

    expect(text).toMatch(
      /^stale \(1\)\nhone\.config\.json exclude dist\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b.*\nverdict: fail\n$/u,
    );
  });

  it("fails a run whose only entry is an authorised location lacking a specific its findings report, and names that specific and the command that removes it", () => {
    const webhook = createRepoPath(WEBHOOK_FILE);
    assert(webhook.outcome === "ok");
    const authorised = createRepoPath(AUTHORISED_FILE);
    assert(authorised.outcome === "ok");
    const notedLocation: PlacedRecord = {
      place: { file: authorised.value, index: 0 },
      record: { ...NOTED_LOCATION_RECORD, file: webhook.value },
    };
    const report = {
      ...EMPTY_REPORT,
      stale: [
        {
          kind: "lacking-binding" as const,
          lacking: { placed: notedLocation, lacking: ["target-type" as const] },
        },
      ],
    };

    const text = renderReport({
      report,
      output: "full",
    });

    expect(text).toMatch(
      /^stale \(1\)\nclaimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts\b.*"written-out-answers".*\btarget-type\b.*\bnode \/work\/shop\/node_modules\/@hailstails\/hone\/src\/hone\.js prune-debt --repo \/work\/shop\b.*\nverdict: fail\n$/u,
    );
  });

  it("fails a run whose only entry is an authorised location binding a target its check's edition does not report, and names the edition that does", () => {
    const webhook = createRepoPath(WEBHOOK_FILE);
    assert(webhook.outcome === "ok");
    const authorised = createRepoPath(AUTHORISED_FILE);
    assert(authorised.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const notedLocation: PlacedRecord = {
      place: { file: authorised.value, index: 0 },
      record: { ...NOTED_LOCATION_RECORD, file: webhook.value },
    };
    const report = {
      ...EMPTY_REPORT,
      stale: [
        {
          kind: "unreported-binding" as const,
          unreported: {
            placed: notedLocation,
            unreported: [
              {
                specific: "target-type" as const,
                check: "claimed-type#unlisted-cast-site" as const,
                from: secondEdition.value,
              },
            ],
          },
        },
      ],
    };

    const text = renderReport({
      report,
      output: "full",
    });

    expect(text).toMatch(
      /^stale \(1\)\nclaimed-type#cast-expressions authorised-location src\/adapters\/stripe-webhook\.ts\b.*"written-out-answers".*\btarget-type\b.*\bclaimed-type#unlisted-cast-site\b.*\b2\b.*\b2\b.*\bcheckSettings\b.*\nverdict: fail\n$/u,
    );
  });

  it("fails a run with a refused record and nothing else", () => {
    const authorised = createRepoPath(AUTHORISED_FILE);
    assert(authorised.outcome === "ok");
    const report = {
      ...EMPTY_REPORT,
      refused: [
        {
          place: { file: authorised.value, index: 1 },
          refusals: [{ kind: "carried-changed-since-base" }],
        },
      ],
    } satisfies RunReport;

    const text = renderReport({
      report,
      output: "verdict-only",
    });

    expect(text).toBe("verdict: fail\n");
  });
});

describe("renderRunSectionsText", () => {
  it("prints every non-empty section in order without a verdict line", () => {
    const { content, engines } = REPORT_CONTENT;
    const order = createRepoPath(ORDER_FILE);
    assert(order.outcome === "ok");
    const authorised = createRepoPath(AUTHORISED_FILE);
    assert(authorised.outcome === "ok");

    const text = renderRunSectionsText({
      report: {
        ...EMPTY_REPORT,
        findings: [{ ...CLOCK_FINDING, file: order.value }],
        refused: [
          {
            place: { file: authorised.value, index: 1 },
            refusals: [{ kind: "carried-changed-since-base" }],
          },
        ],
      },
      output: "full",
      content,
      engines,
      showPage: ({ target }) => target,
      projectCommand: PROJECT_COMMAND,
      pruneCommand: PRUNE_COMMAND,
    });

    expect(text).toMatch(
      /^findings \(1\)\ndate-used-directly#clock-sources walker src\/orders\/charge-order\.ts:14:0 clock\.now\(\) .*\bnode_modules\/@hailstails\/hone\/rules\/typescript\/symptoms\/date-used-directly\.md\b.*\bports-declared-inside\b.*\bwritten-out-answers\b.*\bdoer-or-orchestrator\b.*\bauthorised-location\b.*\bon the clock adapter\nrefused \(1\)\nhone-records\/authorised-locations\/claimed-type\.json records\[1\] carried-changed-since-base\n$/u,
    );
  });

  it("prints nothing for a run with nothing to report", () => {
    const { content, engines } = REPORT_CONTENT;

    const text = renderRunSectionsText({
      report: EMPTY_REPORT,
      output: "full",
      content,
      engines,
      showPage: ({ target }) => target,
      projectCommand: PROJECT_COMMAND,
      pruneCommand: PRUNE_COMMAND,
    });

    expect(text).toBe("");
  });

  it("prints a symptom the content holds in full, and one it does not hold by its name", () => {
    const { content, engines } = REPORT_CONTENT;
    const held = { ruleSet: TOOL_RULE_SET, name: "date-used-directly" };
    const unheld = { ruleSet: TOOL_RULE_SET, name: "unheld-symptom" };

    const text = renderRunSectionsText({
      report: { ...EMPTY_REPORT, symptoms: [held, unheld] },
      output: "full",
      content,
      engines,
      showPage: ({ target }) => target,
      projectCommand: PROJECT_COMMAND,
      pruneCommand: PRUNE_COMMAND,
    });

    expect(text).toMatch(
      /^symptoms \(2\)\ndate-used-directly: Date used directly\b.*\bPorts declared inside\b.*\bWorld values through a port\b.*\bnode_modules\/@hailstails\/hone\/rules\/typescript\/symptoms\/date-used-directly\.md\nunheld-symptom\n$/u,
    );
  });
});

describe("assessmentScopeOf", () => {
  it("marks nothing when the whole assessment ran here", () => {
    const scope = assessmentScopeOf({ report: EMPTY_REPORT });

    expect(scope).toBe("");
  });

  it("marks a partial assessment when part of it was left to another run", () => {
    const scope = assessmentScopeOf({
      report: { ...EMPTY_REPORT, assessment: TEXT_SECTIONS.assessment },
    });

    expect(scope).toBe(" (partial assessment)");
  });
});

it("names the check, the changed files holding its findings, both totals and the amount to remove", () => {
  const cart = createRepoPath("src/cart.ts");
  assert(cart.outcome === "ok");
  const basket = createRepoPath("src/basket.ts");
  assert(basket.outcome === "ok");
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: {
      revision: "pinned",
      issues: [
        {
          kind: "increased",
          check: "claimed-type#cast-expressions",
          files: [cart.value, basket.value],
          ceiling: 2,
          observed: 5,
        },
      ],
    },
  };

  const text = renderReport({
    report,
    output: "actionable",
  });

  expect(text).toMatch(
    /^debt comparison \(1\) against pinned\n.*\bclaimed-type#cast-expressions\b.*\bsrc\/cart\.ts\b.*\bsrc\/basket\.ts\b.*\b2\b.*\b5\b.*\b3\b.*\nverdict: fail\n$/u,
  );
});

it("names a changed debt count beside the findings the run answers with it", () => {
  const cart = createRepoPath("src/cart.ts");
  assert(cart.outcome === "ok");
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: {
      revision: "pinned",
      issues: [
        {
          kind: "head-record-changed",
          check: "claimed-type#cast-expressions",
          file: cart.value,
          recorded: 3,
          answered: 2,
        },
      ],
    },
  };

  const text = renderReport({
    report,
    output: "actionable",
  });

  expect(text).toMatch(
    /^debt comparison \(1\) against pinned\nsrc\/cart\.ts claimed-type#cast-expressions\b.*\b3\b.*\b2\b.*\nverdict: fail\n$/u,
  );
});

it.each([
  {
    landing: "file-wide",
    line: expect.stringMatching(
      /^debt comparison \(1\) against pinned\nsrc\/order\.ts claimed-type#unlisted-cast-site\b.*@ts-expect-error\b.*\beslint-disable-next-line\b.*\bhone record-debt\b.*\nverdict: fail\n$/u,
    ),
  },
  {
    landing: "not-file-wide",
    line: expect.stringMatching(
      /^debt comparison \(1\) against pinned\nsrc\/order\.ts claimed-type#unlisted-cast-site\b.*@ts-expect-error\b.*\beslint-disable-next-line\b.*\nverdict: fail\n$/u,
    ),
  },
  {
    landing: "unread",
    line: expect.stringMatching(
      /^debt comparison \(1\) against pinned\nsrc\/order\.ts claimed-type#unlisted-cast-site\b.*@ts-expect-error\b.*\beslint-disable-next-line\b.*\nverdict: fail\n$/u,
    ),
  },
] as const)(
  "names the remedy for an inline exception reaching the end of a touched file whose landing reads $landing",
  ({ landing, line }) => {
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const report: RunReport = {
      ...EMPTY_REPORT,
      judged: "counted-debt",
      checkTotals: [],
      debtComparison: {
        revision: "pinned",
        issues: [
          {
            kind: "file-wide-directive",
            check: "claimed-type#unlisted-cast-site",
            file: order.value,
            landing,
          },
        ],
      },
    };

    const text = renderReport({
      report,
      output: "actionable",
    });

    expect(text).toEqual(line);
  },
);

it("includes the comparison count or just the verdict at the requested detail", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: { revision: "pinned", issues: [{ kind: "base-refused" }] },
  };

  const counts = renderReport({
    report,
    output: "counts",
  });
  const verdict = renderReport({
    report,
    output: "verdict-only",
  });

  expect(counts).toBe("debt comparison (1) against pinned\nverdict: fail\n");
  expect(verdict).toBe("verdict: fail\n");
});

it("fails the run on one line when no-new-findings cannot use the base", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: { revision: undefined, issues: [{ kind: "base-unavailable" }] },
  };

  const text = renderReport({
    report,
    output: "actionable",
  });

  expect(text).toMatch(/^debt comparison \(1\)\n.*\S.*\nverdict: fail\n$/u);
});

it.each(["on-a-touched-file", "added-or-changed"] as const)(
  "names the file, the symptom, the prune command and the form of a check address for whole-symptom debt %s",
  (held) => {
    const cart = createRepoPath("src/cart.ts");
    assert(cart.outcome === "ok");
    const report: RunReport = {
      ...EMPTY_REPORT,
      judged: "counted-debt",
      checkTotals: [],
      debtComparison: {
        revision: undefined,
        issues: [
          {
            kind: "whole-symptom",
            file: cart.value,
            symptom: "loop-keyword",
            held,
          },
        ],
      },
    };

    const text = renderReport({
      report,
      output: "actionable",
    });

    expect(text).toMatch(
      /^debt comparison \(1\)\nsrc\/cart\.ts loop-keyword: .+\nverdict: fail\n$/u,
    );
    expect(text).toContain(PRUNE_COMMAND);
    expect(text).toContain(CHECK_ADDRESS_FORM);
  },
);

it("gives each debt comparison issue a line naming what it holds", () => {
  const order = createRepoPath("src/order.ts");
  assert(order.outcome === "ok");
  const at = { file: order.value, check: "claimed-type#unlisted-cast-site" } as const;
  const whole = { kind: "whole-symptom", file: order.value, symptom: "loop-keyword" } as const;
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: {
      revision: undefined,
      issues: [
        { kind: "base-unavailable" },
        { kind: "base-refused" },
        { kind: "projection-unmeasured" },
        { kind: "coverage-unavailable", engines: ["walker", "eslint"] },
        { kind: "no-checks" },
        { ...whole, held: "on-a-touched-file" },
        { ...whole, held: "added-or-changed" },
        { ...at, kind: "base-count-missing" },
        { ...at, kind: "unmeasured" },
        { ...at, kind: "suppressed" },
        { ...at, kind: "file-wide-directive", landing: "file-wide" },
        { ...at, kind: "file-wide-directive", landing: "not-file-wide" },
        { ...at, kind: "head-record-changed", recorded: 2, answered: 7 },
        { kind: "increased", check: at.check, files: [order.value], ceiling: 2, observed: 7 },
      ],
    },
  };

  const text = renderReport({
    report,
    output: "actionable",
  });

  expect(text).toMatch(
    /^debt comparison \(14\)\n(?:\S.*\n){3}.*\bwalker\b.*\beslint\b.*\n(?:\S.*\n){3}(?:src\/order\.ts claimed-type#unlisted-cast-site\b.+\n){5}(?:src\/order\.ts claimed-type#unlisted-cast-site\b.*\b2\b.*\b7\b.*\n)claimed-type#unlisted-cast-site\b.*src\/order\.ts.*\nverdict: fail\n$/u,
  );
});

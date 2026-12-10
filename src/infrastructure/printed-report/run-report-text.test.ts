import { assert, describe, expect, it } from "vitest";

import type { CheckFinding } from "../../domain/finding/governance.ts";
import { createCheckEngines, createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type {
  Case,
  Check,
  Engine,
  Pointed,
  Principle,
  Recipe,
  RecordKind,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type { PlacedRecord, SymptomReach } from "../../domain/records/hone-records/hone-record.ts";
import type { WhyChain } from "../../domain/records/why-chain.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../domain/rule-set/clause-id-of.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { disciplineIdOf } from "../../domain/rule-set/discipline-id-of.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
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

const CLOCK_SOURCES = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-17"),
  clause: clauseIdOf("clock-sources"),
};

const TEST_BODY_LOGIC = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-27"),
  clause: clauseIdOf("test-body-logic"),
};

const CAST_EXPRESSIONS = {
  ruleSet: TOOL_RULE_SET,
  discipline: disciplineIdOf("CD-2"),
  clause: clauseIdOf("cast-expressions"),
};

const CLOCK_CHECK: Check = {
  name: "clock-sources",
  symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
  page: "date-used-directly/clock-sources.md",
  clause: CLOCK_SOURCES,
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
};

const TEST_BODY_CHECK: Check = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
  page: "branch-in-a-test/test-body.md",
  clause: TEST_BODY_LOGIC,
  engines: [WALKER],
  forms: ["branching-with-if"],
  findingSpecifics: [],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  clause: CAST_EXPRESSIONS,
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
  clauses: [
    {
      clause: CLOCK_SOURCES,
      sight: {
        kind: "one-symptom",
        symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
      },
    },
    {
      clause: TEST_BODY_LOGIC,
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
      clause: CAST_EXPRESSIONS,
      sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" } },
    },
  ],
  checks: [CLOCK_CHECK, TEST_BODY_CHECK, CAST_CHECK],
  namedBans: [{ outsideDependency: "lodash" }],
};

const PROJECT_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop";

const PRUNE_COMMAND =
  "node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop";

const ORDER_FILE = repoPathOf("src/orders/charge-order.ts");

const WEBHOOK_FILE = repoPathOf("src/adapters/stripe-webhook.ts");

const AUTHORISED_FILE = repoPathOf("hone-records/authorised-locations/claimed-type.json");

const CLOCK_FINDING: CheckFinding = {
  ruleSet: TOOL_RULE_SET,
  check: "date-used-directly#clock-sources",
  mechanism: AUDIT,
  file: ORDER_FILE,
  anchor: { line: 14, column: 0 },
  snippet: "clock.now()",
};

const CAST_FINDING: CheckFinding = {
  ruleSet: TOOL_RULE_SET,
  check: "claimed-type#cast-expressions",
  mechanism: ESLINT,
  file: WEBHOOK_FILE,
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
};

const DEBT: PlacedRecord = {
  place: { file: repoPathOf("hone-records/debt/claimed-type.json"), index: 0 },
  record: {
    kind: "debt",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    reach: WHOLE_SYMPTOM,
    file: WEBHOOK_FILE,
    holding: { held: "stated" },
  },
};

const NOTED_LOCATION: PlacedRecord = {
  place: { file: AUTHORISED_FILE, index: 0 },
  record: {
    kind: "authorised-location",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    reach: { reaches: "one-check", check: CAST_CHECK },
    file: WEBHOOK_FILE,
    holding: {
      binding: {},
      held: "stated",
      owing: {
        matches: "not-the-catalogue",
        note: { kind: "owes-not-owed", case: GIVES_A_VALUE_ITS_TYPE, owes: "written-out-answers" },
      },
      whyChain: CAUSAL_WHY_CHAIN,
    },
  },
};

const EMPTY_REPORT: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
  excluded: [],
  "not-adopted": [],
  "not-run": [],
  editions: [],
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

const EVERY_SECTION = {
  judged: "touched-debt",
  "nested-repositories": [repoPathOf("packages/web")],
  excluded: [repoPathOf("dist")],
  "not-adopted": [CAST_CHECK],
  "not-run": [TEST_BODY_CHECK],
  findings: [CLOCK_FINDING],
  answered: [{ finding: CAST_FINDING, by: [NOTED_LOCATION] }],
  held: [
    {
      exception: {
        ruleSet: "hone",
        kind: "inline-disable",
        check: "claimed-type#cast-expressions",
        file: WEBHOOK_FILE,
        line: 8,
        text: "// eslint-disable-next-line @typescript-eslint/consistent-type-assertions",
        reach: "one-check",
        extent: "lines",
        mechanism: ESLINT,
      },
      by: [NOTED_LOCATION],
    },
  ],
  available: [CLOCK_CHECK],
  stale: [{ kind: "record", record: { placed: NOTED_LOCATION, reason: "credited-nothing" } }],
  unjudged: [{ placed: NOTED_LOCATION, cause: "file-not-measured" }],
  forfeited: [DEBT],
  unrecorded: [
    {
      ruleSet: "hone",
      kind: "ignore",
      check: "claimed-type#cast-expressions",
      file: WEBHOOK_FILE,
      mechanism: ESLINT,
    },
  ],
  debtCounts: [],
  debtFindingCounts: createFindingCounts({ findings: [] }),
  misnamed: [
    {
      kind: "version-1-id",
      ruleId: "hone/no-class-authoring",
      file: WEBHOOK_FILE,
      line: 3,
      text: "// eslint-disable-next-line hone/no-class-authoring",
      replacedBy: ["hone/authored-class-or-this#class-keyword"],
    },
  ],
  paid: [{ debt: DEBT, answeredBy: [NOTED_LOCATION] }],
  refused: [
    {
      place: { file: AUTHORISED_FILE, index: 1 },
      refusals: [{ kind: "carried-changed-since-base" }],
    },
  ],
  unmeasured: [{ kind: "forfeiture-unmeasured", base: { state: "not-given" } }],
  "projection-problems": [
    {
      scope: "projection",
      engine: ESLINT_ENGINE,
      state: "out-of-date",
      file: repoPathOf("hone.eslint.mjs"),
    },
  ],
  assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 2 }],
  "settings-notes": [{ kind: "declared-not-read", key: "layers" }],
  "record-notes": [
    {
      place: NOTED_LOCATION.place,
      note: { kind: "owes-not-owed", case: GIVES_A_VALUE_ITS_TYPE, owes: "written-out-answers" },
    },
  ],
  carried: [
    {
      place: { file: AUTHORISED_FILE, index: 2 },
      lacks: ["case"],
      standing: { judgement: "established" },
    },
  ],
  symptoms: [DATE_USED_DIRECTLY],
} satisfies Omit<RunReport, "editions">;

const createEverySection = ({
  edition,
  latest,
}: {
  readonly edition: Edition;
  readonly latest: Edition;
}): RunReport => ({
  ...EVERY_SECTION,
  editions: [{ check: CLOCK_CHECK, engine: WALKER, edition, latest }],
});

const NOTE = 'note: gives-a-value-its-type does not owe "written-out-answers"';

const LINES = {
  excluded: "dist",
  notAdopted: "claimed-type#cast-expressions",
  notRun: "branch-in-a-test#test-body adopted, engine not run: enforced by review",
  editions: "date-used-directly#clock-sources walker edition 1 of 2",
  findings: `date-used-directly#clock-sources walker src/orders/charge-order.ts:14:0 clock.now() symptom: date-used-directly (node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md) may indicate: ports-declared-inside, written-out-answers, doer-or-orchestrator correct uses: authorised-location (correct use) on the clock adapter`,
  answered: `claimed-type#cast-expressions eslint src/adapters/stripe-webhook.ts:4:9 body as Event answered by authorised-location ${NOTE}`,
  held: `claimed-type#cast-expressions eslint inline-disable src/adapters/stripe-webhook.ts:8 // eslint-disable-next-line @typescript-eslint/consistent-type-assertions held by authorised-location ${NOTE}`,
  available: "date-used-directly#clock-sources",
  stale: `claimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts ${NOTE}; nothing it holds is found: run ${PRUNE_COMMAND} to remove it`,
  unjudged:
    "claimed-type#cast-expressions file-not-measured: hone-records/authorised-locations/claimed-type.json records[0]",
  forfeited: `claimed-type debt src/adapters/stripe-webhook.ts; this change touched its file, so it no longer answers: fix what it held, then run ${PRUNE_COMMAND} to remove it`,
  unrecorded: "claimed-type#cast-expressions eslint ignore src/adapters/stripe-webhook.ts",
  misnamed:
    "src/adapters/stripe-webhook.ts:3 version-1-id hone/no-class-authoring write hone/authored-class-or-this#class-keyword // eslint-disable-next-line hone/no-class-authoring",
  paid: `claimed-type debt src/adapters/stripe-webhook.ts answered by authorised-location ${NOTE}; run ${PRUNE_COMMAND} to remove the paid debt`,
  refused:
    "hone-records/authorised-locations/claimed-type.json records[1] carried-changed-since-base",
  unmeasured:
    'forfeiture-unmeasured no-base-revision: no base was given, so debt cannot be checked for forfeiture; pass --target with the branch this change lands on, such as origin/main, or set target in hone.config.json, or leave forfeiture to another run with "forfeiture": "elsewhere" in hone.config.json or --forfeiture elsewhere',
  projectionProblems: `eslint out-of-date: hone.eslint.mjs differs from what hone project writes now; run ${PROJECT_COMMAND} and commit every file it writes`,
  assessment: "forfeiture elsewhere: 2 debt records not checked for forfeiture in this run",
  notes: "layers is declared; no check reads it yet",
  recordNotes:
    'hone-records/authorised-locations/claimed-type.json records[0] owes-not-owed: gives-a-value-its-type does not owe "written-out-answers"',
  carried: "hone-records/authorised-locations/claimed-type.json records[2] established lacks case",
  symptoms: `date-used-directly: Date used directly. May indicate: needs the current time, a random value, a new id or an outside ordering → Ports declared inside, Written-out answers; does one job → Doer or orchestrator. The breach usually sits in the unit that should be passed the time, often a doer doing two jobs. Recipe: World values through a port. Read node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md`,
};

const CONTENT = {
  ...createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: REPORT_CATALOGUE }] }),
  ...createCheckEngines({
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
    catalogue: REPORT_CATALOGUE,
    content: CONTENT,
    showPage: ({ target }) => target,
    projectCommand: PROJECT_COMMAND,
    pruneCommand: PRUNE_COMMAND,
    base: { measured: "no", base: { state: "not-given" } },
  });

describe("mapRunReportToFailingLines", () => {
  it("gives each failing section's heading and lines, in report order, and nothing of the rest", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const latest = createEdition("2");
    assert(latest.outcome === "ok");
    const report = createEverySection({ edition: edition.value, latest: latest.value });

    const lines = mapRunReportToFailingLines({
      report,
      catalogue: REPORT_CATALOGUE,
      content: CONTENT,
      showPage: ({ target }) => target,
      projectCommand: PROJECT_COMMAND,
      pruneCommand: PRUNE_COMMAND,
    });

    expect(lines).toEqual([
      "findings (1)",
      LINES.findings,
      "stale (1)",
      LINES.stale,
      "forfeited (1)",
      LINES.forfeited,
      "unrecorded (1)",
      LINES.unrecorded,
      "misnamed (1)",
      LINES.misnamed,
      "refused (1)",
      LINES.refused,
      "unmeasured (1)",
      LINES.unmeasured,
      "projection-problems (1)",
      LINES.projectionProblems,
    ]);
  });

  it("gives no lines for a run that passes", () => {
    const report = { ...EMPTY_REPORT, paid: EVERY_SECTION.paid };

    const lines = mapRunReportToFailingLines({
      report,
      catalogue: REPORT_CATALOGUE,
      content: CONTENT,
      showPage: ({ target }) => target,
      projectCommand: PROJECT_COMMAND,
      pruneCommand: PRUNE_COMMAND,
    });

    expect(lines).toEqual([]);
  });
});

describe("renderRunReportText", () => {
  it("prints only the verdict for a run with nothing to report", () => {
    const text = renderReport({ report: EMPTY_REPORT, output: "full" });

    expect(text).toBe("verdict: pass\n");
  });

  it.each(["full", "actionable", "counts", "verdict-only"] as const)(
    "heads the %s output with the branch point the run measured from",
    (output) => {
      const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
      assert(baseCommit.outcome === "ok");
      const text = renderRunReportText({
        report: EMPTY_REPORT,
        output,
        catalogue: REPORT_CATALOGUE,
        content: CONTENT,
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

      expect(text).toBe(
        "base: ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e (branch point with origin/main)\nverdict: pass\n",
      );
    },
  );

  it("prints every non-empty section in order, each headed by its count, then the verdict", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const latest = createEdition("2");
    assert(latest.outcome === "ok");
    const everySection = createEverySection({ edition: edition.value, latest: latest.value });

    const text = renderReport({ report: everySection, output: "full" });

    expect(text).toBe(
      'excluded (1)\ndist\nnested-repositories (1)\npackages/web: holds its own hone.config.json, so this run leaves it to that folder\'s own check\nnot-adopted (1)\nclaimed-type#cast-expressions\nnot-run (1)\nbranch-in-a-test#test-body adopted, engine not run: enforced by review\neditions (1)\ndate-used-directly#clock-sources walker edition 1 of 2\nfindings (1)\ndate-used-directly#clock-sources walker src/orders/charge-order.ts:14:0 clock.now() symptom: date-used-directly (node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md) may indicate: ports-declared-inside, written-out-answers, doer-or-orchestrator correct uses: authorised-location (correct use) on the clock adapter\nanswered (1)\nclaimed-type#cast-expressions eslint src/adapters/stripe-webhook.ts:4:9 body as Event answered by authorised-location note: gives-a-value-its-type does not owe "written-out-answers"\nheld (1)\nclaimed-type#cast-expressions eslint inline-disable src/adapters/stripe-webhook.ts:8 // eslint-disable-next-line @typescript-eslint/consistent-type-assertions held by authorised-location note: gives-a-value-its-type does not owe "written-out-answers"\navailable (1)\ndate-used-directly#clock-sources\nstale (1)\nclaimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: gives-a-value-its-type does not owe "written-out-answers"; nothing it holds is found: run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it\nunjudged (1)\nclaimed-type#cast-expressions file-not-measured: hone-records/authorised-locations/claimed-type.json records[0]\nforfeited (1)\nclaimed-type debt src/adapters/stripe-webhook.ts; this change touched its file, so it no longer answers: fix what it held, then run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it\nunrecorded (1)\nclaimed-type#cast-expressions eslint ignore src/adapters/stripe-webhook.ts\nmisnamed (1)\nsrc/adapters/stripe-webhook.ts:3 version-1-id hone/no-class-authoring write hone/authored-class-or-this#class-keyword // eslint-disable-next-line hone/no-class-authoring\npaid (1)\nclaimed-type debt src/adapters/stripe-webhook.ts answered by authorised-location note: gives-a-value-its-type does not owe "written-out-answers"; run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove the paid debt\nrefused (1)\nhone-records/authorised-locations/claimed-type.json records[1] carried-changed-since-base\nunmeasured (1)\nforfeiture-unmeasured no-base-revision: no base was given, so debt cannot be checked for forfeiture; pass --target with the branch this change lands on, such as origin/main, or set target in hone.config.json, or leave forfeiture to another run with "forfeiture": "elsewhere" in hone.config.json or --forfeiture elsewhere\nprojection-problems (1)\neslint out-of-date: hone.eslint.mjs differs from what hone project writes now; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes\nassessment (1)\nforfeiture elsewhere: 2 debt records not checked for forfeiture in this run\nsettings-notes (1)\nlayers is declared; no check reads it yet\nrecord-notes (1)\nhone-records/authorised-locations/claimed-type.json records[0] owes-not-owed: gives-a-value-its-type does not owe "written-out-answers"\ncarried (1)\nhone-records/authorised-locations/claimed-type.json records[2] established lacks case\nsymptoms (1)\ndate-used-directly: Date used directly. May indicate: needs the current time, a random value, a new id or an outside ordering → Ports declared inside, Written-out answers; does one job → Doer or orchestrator. The breach usually sits in the unit that should be passed the time, often a doer doing two jobs. Recipe: World values through a port. Read node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md\nfindings for date-used-directly#clock-sources: 1\nverdict: fail (partial assessment)\n',
    );
  });

  it("leaves out the informational sections when it prints failures only, and keeps paid debt, whose next step a hook must see", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const latest = createEdition("2");
    assert(latest.outcome === "ok");
    const everySection = createEverySection({ edition: edition.value, latest: latest.value });

    const text = renderReport({ report: everySection, output: "actionable" });

    expect(text).toBe(
      'findings (1)\ndate-used-directly#clock-sources walker src/orders/charge-order.ts:14:0 clock.now() symptom: date-used-directly (node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md) may indicate: ports-declared-inside, written-out-answers, doer-or-orchestrator correct uses: authorised-location (correct use) on the clock adapter\nstale (1)\nclaimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: gives-a-value-its-type does not owe "written-out-answers"; nothing it holds is found: run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it\nforfeited (1)\nclaimed-type debt src/adapters/stripe-webhook.ts; this change touched its file, so it no longer answers: fix what it held, then run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it\nunrecorded (1)\nclaimed-type#cast-expressions eslint ignore src/adapters/stripe-webhook.ts\nmisnamed (1)\nsrc/adapters/stripe-webhook.ts:3 version-1-id hone/no-class-authoring write hone/authored-class-or-this#class-keyword // eslint-disable-next-line hone/no-class-authoring\npaid (1)\nclaimed-type debt src/adapters/stripe-webhook.ts answered by authorised-location note: gives-a-value-its-type does not owe "written-out-answers"; run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove the paid debt\nrefused (1)\nhone-records/authorised-locations/claimed-type.json records[1] carried-changed-since-base\nunmeasured (1)\nforfeiture-unmeasured no-base-revision: no base was given, so debt cannot be checked for forfeiture; pass --target with the branch this change lands on, such as origin/main, or set target in hone.config.json, or leave forfeiture to another run with "forfeiture": "elsewhere" in hone.config.json or --forfeiture elsewhere\nprojection-problems (1)\neslint out-of-date: hone.eslint.mjs differs from what hone project writes now; run node /work/shop/node_modules/@hailstails/hone/src/hone.js project --repo /work/shop and commit every file it writes\nsymptoms (1)\ndate-used-directly: Date used directly. May indicate: needs the current time, a random value, a new id or an outside ordering → Ports declared inside, Written-out answers; does one job → Doer or orchestrator. The breach usually sits in the unit that should be passed the time, often a doer doing two jobs. Recipe: World values through a port. Read node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md\nfindings for date-used-directly#clock-sources: 1\nverdict: fail (partial assessment)\n',
    );
  });

  it("prints each section's heading alone, naming the role of each that does not fail the run, when it prints counts", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const latest = createEdition("2");
    assert(latest.outcome === "ok");
    const everySection = createEverySection({ edition: edition.value, latest: latest.value });

    const text = renderReport({ report: everySection, output: "counts" });

    expect(text).toBe(
      `excluded (1) informational\nnested-repositories (1) informational\nnot-adopted (1) informational\nnot-run (1) informational\neditions (1) informational\nfindings (1)\nanswered (1) informational\nheld (1) informational\navailable (1) informational\nstale (1)\nunjudged (1) informational\nforfeited (1)\nunrecorded (1)\nmisnamed (1)\npaid (1) next-step\nrefused (1)\nunmeasured (1)\nprojection-problems (1)\nassessment (1) informational\nsettings-notes (1) informational\nrecord-notes (1) informational\ncarried (1) informational\nsymptoms (1) guidance\nfindings for date-used-directly#clock-sources: 1\nverdict: fail (partial assessment)\n`,
    );
  });

  it("prints the finding count and verdict in verdict-only output", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const latest = createEdition("2");
    assert(latest.outcome === "ok");
    const everySection = createEverySection({ edition: edition.value, latest: latest.value });

    const text = renderReport({ report: everySection, output: "verdict-only" });

    expect(text).toBe(
      "findings for date-used-directly#clock-sources: 1\nverdict: fail (partial assessment)\n",
    );
  });

  it("passes a run whose answered finding and held inline disable carry a catalogue note, with its notes, carried records and symptoms", () => {
    const text = renderReport({
      report: {
        ...EMPTY_REPORT,
        answered: EVERY_SECTION.answered,
        held: EVERY_SECTION.held,
        "settings-notes": EVERY_SECTION["settings-notes"],
        carried: EVERY_SECTION.carried,
        symptoms: EVERY_SECTION.symptoms,
      },
      output: "verdict-only",
    });

    expect(text).toBe("verdict: pass\n");
  });

  it("prints a record's catalogue note under record-notes though the record answers no finding, and passes the run", () => {
    const text = renderReport({
      report: { ...EMPTY_REPORT, "record-notes": EVERY_SECTION["record-notes"] },
      output: "full",
    });

    expect(text).toBe(
      'record-notes (1)\nhone-records/authorised-locations/claimed-type.json records[0] owes-not-owed: gives-a-value-its-type does not owe "written-out-answers"\nverdict: pass\n',
    );
  });

  it("passes a run whose only entry is paid debt, and prints it with its next step when it prints failures only", () => {
    const text = renderReport({
      report: { ...EMPTY_REPORT, paid: EVERY_SECTION.paid },
      output: "actionable",
    });

    expect(text).toBe(
      'paid (1)\nclaimed-type debt src/adapters/stripe-webhook.ts answered by authorised-location note: gives-a-value-its-type does not owe "written-out-answers"; run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove the paid debt\nverdict: pass\n',
    );
  });

  it("passes a run with a partial assessment and says so", () => {
    const text = renderReport({
      report: { ...EMPTY_REPORT, assessment: EVERY_SECTION.assessment },
      output: "verdict-only",
    });

    expect(text).toBe("verdict: pass (partial assessment)\n");
  });

  it("fails a run whose only entry is an exclude entry matching no tracked file, and says how to remove it", () => {
    const text = renderReport({
      report: { ...EMPTY_REPORT, stale: [{ kind: "exclude", exclude: repoPathOf("dist") }] },
      output: "full",
    });

    expect(text).toBe(
      "stale (1)\nhone.config.json exclude dist; it matches no tracked file, and a run reads only tracked files, so it has no effect: run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it\nverdict: fail\n",
    );
  });

  it("fails a run whose only entry is an authorised location lacking a specific its findings report, and says to authorise it, then remove it", () => {
    const report = {
      ...EMPTY_REPORT,
      stale: [
        {
          kind: "lacking-binding" as const,
          lacking: { placed: NOTED_LOCATION, lacking: ["target-type" as const] },
        },
      ],
    };

    const text = renderReport({ report, output: "full" });

    expect(text).toBe(
      'stale (1)\nclaimed-type#cast-expressions authorised-location src/adapters/stripe-webhook.ts note: gives-a-value-its-type does not owe "written-out-answers"; its findings report target-type, which it does not bind: authorise each one it should answer, then run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to remove it\nverdict: fail\n',
    );
  });

  it("fails a run with a refused record and nothing else", () => {
    const text = renderReport({
      report: { ...EMPTY_REPORT, refused: EVERY_SECTION.refused },
      output: "verdict-only",
    });

    expect(text).toBe("verdict: fail\n");
  });
});

describe("renderRunSectionsText", () => {
  it("prints every non-empty section in order without a verdict line", () => {
    const text = renderRunSectionsText({
      report: {
        ...EMPTY_REPORT,
        findings: EVERY_SECTION.findings,
        refused: EVERY_SECTION.refused,
      },
      output: "full",
      catalogue: REPORT_CATALOGUE,
      content: CONTENT,
      showPage: ({ target }) => target,
      projectCommand: PROJECT_COMMAND,
      pruneCommand: PRUNE_COMMAND,
    });

    expect(text).toBe(
      "findings (1)\ndate-used-directly#clock-sources walker src/orders/charge-order.ts:14:0 clock.now() symptom: date-used-directly (node_modules/@hailstails/hone/rules/typescript/symptoms/date-used-directly.md) may indicate: ports-declared-inside, written-out-answers, doer-or-orchestrator correct uses: authorised-location (correct use) on the clock adapter\nrefused (1)\nhone-records/authorised-locations/claimed-type.json records[1] carried-changed-since-base\n",
    );
  });

  it("prints nothing for a run with nothing to report", () => {
    const text = renderRunSectionsText({
      report: EMPTY_REPORT,
      output: "full",
      catalogue: REPORT_CATALOGUE,
      content: CONTENT,
      showPage: ({ target }) => target,
      projectCommand: PROJECT_COMMAND,
      pruneCommand: PRUNE_COMMAND,
    });

    expect(text).toBe("");
  });
});

describe("assessmentScopeOf", () => {
  it("marks nothing when the whole assessment ran here", () => {
    const scope = assessmentScopeOf({ report: EMPTY_REPORT });

    expect(scope).toBe("");
  });

  it("marks a partial assessment when part of it was left to another run", () => {
    const scope = assessmentScopeOf({
      report: { ...EMPTY_REPORT, assessment: EVERY_SECTION.assessment },
    });

    expect(scope).toBe(" (partial assessment)");
  });
});

it("names the check, the changed files holding its findings, both totals and the amount to remove", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    baselined: [],
    debtComparison: {
      revision: "pinned",
      issues: [
        {
          kind: "increased",
          check: "claimed-type#cast-expressions",
          files: [repoPathOf("src/cart.ts"), repoPathOf("src/basket.ts")],
          ceiling: 2,
          observed: 5,
        },
      ],
    },
  };

  const text = renderReport({ report, output: "actionable" });

  expect(text).toContain("claimed-type#cast-expressions");
  expect(text).toContain("src/cart.ts, src/basket.ts");
  expect(text).toContain("landing 2, observed 5; remove 3");
  expect(text).toMatch(/verdict: fail\s*$/);
});

it("names a changed debt count beside the findings the run answers with it", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    baselined: [],
    debtComparison: {
      revision: "pinned",
      issues: [
        {
          kind: "head-record-changed",
          check: "claimed-type#cast-expressions",
          file: repoPathOf("src/cart.ts"),
          recorded: 3,
          answered: 2,
        },
      ],
    },
  };

  const text = renderReport({ report, output: "actionable" });

  expect(text).toContain("src/cart.ts claimed-type#cast-expressions: debt count 3");
  expect(text).toContain("the 2 findings this run answers");
});

it.each([
  {
    landing: "file-wide",
    expected:
      "debt comparison (1) against pinned\nsrc/order.ts claimed-type#unlisted-cast-site: suppressed coverage, as an inline exception reaches the end of the file; replace it with line-scoped ones, such as @ts-expect-error or eslint-disable-next-line, then run hone record-debt to write the count\n",
  },
  {
    landing: "not-file-wide",
    expected:
      "debt comparison (1) against pinned\nsrc/order.ts claimed-type#unlisted-cast-site: suppressed coverage, as an inline exception reaches the end of the file; replace it with line-scoped ones, such as @ts-expect-error or eslint-disable-next-line, in a change that also fixes what it hid\n",
  },
  {
    landing: "unread",
    expected:
      "debt comparison (1) against pinned\nsrc/order.ts claimed-type#unlisted-cast-site: suppressed coverage, as an inline exception reaches the end of the file; replace it with line-scoped ones, such as @ts-expect-error or eslint-disable-next-line, in a change that also fixes what it hid\n",
  },
] as const)(
  "names the remedy for an inline exception reaching the end of a touched file whose landing reads $landing",
  ({ landing, expected }) => {
    const report: RunReport = {
      ...EMPTY_REPORT,
      judged: "counted-debt",
      checkTotals: [],
      baselined: [],
      debtComparison: {
        revision: "pinned",
        issues: [
          {
            kind: "file-wide-directive",
            check: "claimed-type#unlisted-cast-site",
            file: repoPathOf("src/order.ts"),
            landing,
          },
        ],
      },
    };

    const text = renderReport({ report, output: "actionable" });

    expect(text).toContain(expected);
  },
);

it("names record-debt as the remedy for a count below what the run answers once a file-wide inline exception is replaced", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    baselined: [],
    debtComparison: {
      revision: "pinned",
      issues: [
        {
          kind: "baselined-under-counted",
          check: "claimed-type#unlisted-cast-site",
          file: repoPathOf("src/order.ts"),
          recorded: 5,
          answered: 6,
        },
      ],
    },
  };

  const text = renderReport({ report, output: "actionable" });

  expect(text).toContain(
    "debt comparison (1) against pinned\nsrc/order.ts claimed-type#unlisted-cast-site: debt count 5 is below the 6 findings this run answers with it, as the file no longer holds the inline exception that reached its end; run hone record-debt to write 6\n",
  );
});

it("includes the comparison count or just the verdict at the requested detail", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    baselined: [],
    debtComparison: { revision: "pinned", issues: [{ kind: "base-refused" }] },
  };

  const counts = renderReport({ report, output: "counts" });
  const verdict = renderReport({ report, output: "verdict-only" });

  expect(counts).toBe("debt comparison (1) against pinned\nverdict: fail\n");
  expect(verdict).toBe("verdict: fail\n");
});

it("explains how to restore the landing history when no-new-findings cannot use the base", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    baselined: [],
    debtComparison: { revision: undefined, issues: [{ kind: "base-unavailable" }] },
  };

  const text = renderReport({ report, output: "actionable" });

  expect(text).toContain("debt comparison (1)\n");
  expect(text).toMatch(/update your branch.*include the pinned landing commit/);
  expect(text).toMatch(/verdict: fail\s*$/);
});

it("names the prune-debt remedy once for whole-symptom debt on a file the change touched", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    baselined: [],
    debtComparison: {
      revision: undefined,
      issues: [
        {
          kind: "whole-symptom",
          file: repoPathOf("src/cart.ts"),
          symptom: "loop-keyword",
          held: "on-a-touched-file",
        },
      ],
    },
  };

  const text = renderReport({ report, output: "actionable" });

  expect(text).toContain(
    "debt comparison (1)\nsrc/cart.ts loop-keyword: its debt answers the whole symptom and holds no count per check, so a change cannot touch the file; in a change that does not touch it, run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to replace it with counted <symptom>#<check> debt\n",
  );
});

it("names the prune-debt remedy for whole-symptom debt added or changed since landing", () => {
  const report: RunReport = {
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    baselined: [],
    debtComparison: {
      revision: undefined,
      issues: [
        {
          kind: "whole-symptom",
          file: repoPathOf("src/cart.ts"),
          symptom: "loop-keyword",
          held: "added-or-changed",
        },
      ],
    },
  };

  const text = renderReport({ report, output: "actionable" });

  expect(text).toContain(
    "debt comparison (1)\nsrc/cart.ts loop-keyword: debt answering the whole symptom was added or changed and holds no count per check; run node /work/shop/node_modules/@hailstails/hone/src/hone.js prune-debt --repo /work/shop to replace it with counted <symptom>#<check> debt\n",
  );
});

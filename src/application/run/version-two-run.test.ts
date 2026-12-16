import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import type {
  Case,
  Check,
  Engine,
  Principle,
  Recipe,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { CountedChecks } from "../../domain/records/answering/counted-checks.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { RequestedBase } from "../../domain/repository/base-request.ts";
import type { Commit } from "../../domain/repository/commit-types.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { ClauseAddress, TeamRuleSet } from "../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import type { LintCheckBinding } from "../../domain/runner/check-binding.ts";
import type { BoundCheckHit } from "../../domain/runner/check-observations.ts";
import type { AssessmentRequest, OverrideForfeiture } from "../../domain/settings/assessment.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { BaseReads } from "../ports/base-reads.ts";
import type { EngineCheck, NamedEngineRun } from "../ports/engine/engine-run.ts";
import type { NamedSettingsReading } from "./settings/read-settings.ts";
import {
  measureEngines,
  readSettledCatalogue,
  createVersionTwoInputs,
  mapInputsToForfeiture,
  type VersionTwoPlan,
  type VersionTwoStages,
  runVersionTwo,
} from "./version-two-run.ts";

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

const GIVES_A_VALUE_ITS_TYPE: Case = {
  ruleSet: TOOL_RULE_SET,
  name: "gives-a-value-its-type",
  title: "Gives a value its type",
  standing: "accepted",
  owes: [{ kind: "rule", rule: DECLARED_NOT_ASSERTED }],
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

const DEBT: UnboundRecordKind = {
  name: "debt",
  title: "Debt",
  phrase: "debt",
  todaysFormat: "file-carve-out",
};

const AUTHORISED_LOCATION: AuthorisedLocationKind = {
  name: "authorised-location",
  title: "Authorised location",
  phrase: "an authorised location",
  todaysFormat: "authorised-location",
};

const DATE_USED_DIRECTLY: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "date-used-directly",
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
      kind: AUTHORISED_LOCATION,
      at: "on the clock adapter",
      binds: [],
    },
  ],
};

const BRANCH_IN_A_TEST: Symptom = {
  ruleSet: TOOL_RULE_SET,
  name: "branch-in-a-test",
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
  correctUses: [{ situation: "a schema proves the type", kind: AUTHORISED_LOCATION, binds: [] }],
};

const CLOCK_CHECK = {
  name: "clock-sources",
  symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
  page: "date-used-directly/clock-sources.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const TEST_BODY_CHECK = {
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
  page: "branch-in-a-test/test-body.md",
  engines: [WALKER],
  forms: ["branching-with-if"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const REPORT_ADDRESSES = [
  "CD-17#clock-sources",
  "CD-27#test-body-logic",
  "CD-2#cast-expressions",
] as const;

const createReportFixtures = (request: {
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly castExpressions: ClauseAddress;
}) => {
  const { clockSources, testBodyLogic, castExpressions } = request;
  const clockCheck: Check = { ...CLOCK_CHECK, clause: clockSources };
  const testBodyCheck: Check = { ...TEST_BODY_CHECK, clause: testBodyLogic };
  const castCheck: Check = { ...CAST_CHECK, clause: castExpressions };

  const reportCatalogue: SymptomCatalogue = {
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
    recordKinds: [AUTHORISED_LOCATION, DEBT],
    symptoms: [DATE_USED_DIRECTLY, BRANCH_IN_A_TEST, CLAIMED_TYPE],
    clauses: [
      {
        clause: clockSources,
        sight: {
          kind: "one-symptom",
          symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
        },
      },
      {
        clause: testBodyLogic,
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
        clause: castExpressions,
        sight: { kind: "one-symptom", symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" } },
      },
    ],
    checks: [clockCheck, testBodyCheck, castCheck],
    namedBans: [{ outsideDependency: "lodash" }],
  };

  return { clockCheck, testBodyCheck, castCheck, reportCatalogue };
};

const CAST_BINDING = {
  address: "claimed-type#cast-expressions",
  ruleSet: TOOL_RULE_SET,
  engine: ESLINT,
  checkOptions: { kind: "none" },
  anchor: { kind: "file" },
  pieceRoot: "/install/pieces",
  settings: {},
  checkSettings: {},
} satisfies Omit<LintCheckBinding, "edition">;

const UNSELECTED_SETTINGS = {
  available: [],
  selection: {
    selected: [],
    notAdopted: [],
    notRun: [],
    excluded: [],
    eslintConfigRoots: [],
  },
  runSettings: { reportOutput: "actionable", assessment: { forfeiture: "this-run" } },
  eslintConfigLookup: { lookup: "detected" },
  eslintProjectionKind: "mjs",
  target: undefined,
  conventions: DEFAULT_CONVENTIONS,
  notes: [],
} satisfies Omit<NamedSettingsReading, "content">;

const createSettings = (request: {
  readonly edition: Edition;
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly castExpressions: ClauseAddress;
}): NamedSettingsReading => ({
  ...UNSELECTED_SETTINGS,
  content: createRuleContent({
    catalogues: [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: createReportFixtures({
          clockSources: request.clockSources,
          testBodyLogic: request.testBodyLogic,
          castExpressions: request.castExpressions,
        }).reportCatalogue,
      },
    ],
  }),
  selection: {
    ...UNSELECTED_SETTINGS.selection,
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: "claimed-type#cast-expressions" },
        check: { ...CAST_CHECK, clause: request.castExpressions },
        exceptions: "allowed",
        binding: { ...CAST_BINDING, edition: request.edition },
        editions: {
          declared: [request.edition],
          default: request.edition,
          latest: request.edition,
        },
      },
    ],
  },
});

const LOOP_COUNTED: CountedChecks = {
  checks: new Set(["loop-keyword#loop-statement"]),
  symptoms: new Set(["loop-keyword"]),
};

const RECORDS: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

const createClaimedTypeDebt = (request: {
  readonly debtFile: RepoPath;
  readonly sourceFile: RepoPath;
}): RecordsReading => ({
  ...RECORDS,
  records: [
    {
      place: { file: request.debtFile, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "whole-symptom" },
        file: request.sourceFile,
        holding: { held: "stated" },
      },
    },
  ],
});

const HIT = {
  ruleSet: "hone",
  check: "claimed-type#cast-expressions",
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
} satisfies Omit<BoundCheckHit, "file">;

const STAGE_CHECKS: readonly EngineCheck[] = [
  {
    name: "clock-sources",
    symptom: {
      ruleSet: TOOL_RULE_SET,
      name: "date-used-directly",
      title: "Date used directly",
    },
    engines: [WALKER],
  },
  {
    name: "test-body",
    symptom: {
      ruleSet: TOOL_RULE_SET,
      name: "branch-in-a-test",
      title: "Branch in a test",
    },
    engines: [WALKER],
  },
  {
    name: "cast-expressions",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type", title: "Claimed type" },
    engines: [ESLINT_ENGINE],
  },
];

const RUN: NamedEngineRun = {
  mechanism: ESLINT,
  hits: [],
  nativeExceptions: [],
  coverableKinds: [],
  projection: "current",
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const CATALOGUE_UNREAD: RunLoadFailure = {
  context: "shared",
  failure: {
    kind: "catalogue-not-read",
    path: "/install/rules/typescript/symptoms.json",
    reason: { reason: "absent" },
  },
};

const SETTINGS_ABSENT: RunLoadFailure = {
  context: "shared",
  failure: { kind: "config-absent", repo: "/repo" },
};

const GIVEN_BASE: RequestedBase = {
  kind: "given",
  base: { kind: "commit", revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" },
};

const BASE_READS: BaseReads = {
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changedFiles: vi.fn<BaseReads["changedFiles"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
  landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
};

const createStubStages = ({
  baseCommit,
  edition,
  clockSources,
  testBodyLogic,
  castExpressions,
  tracked = [],
  ...request
}: Partial<VersionTwoStages> & {
  readonly baseCommit: Commit;
  readonly edition: Edition;
  readonly tracked?: readonly RepoPath[];
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly castExpressions: ClauseAddress;
}): VersionTwoStages => ({
  catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
    outcome: "ok",
    value: createReportFixtures({ clockSources, testBodyLogic, castExpressions }).reportCatalogue,
  }),
  settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
    outcome: "ok",
    value: createSettings({
      edition,
      clockSources,
      testBodyLogic,
      castExpressions,
    }),
  }),
  base: vi.fn<VersionTwoStages["base"]>().mockReturnValue({
    outcome: "ok",
    value: {
      measured: "yes",
      commit: baseCommit,
      provenance: "in-history",
    },
  }),
  reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue(BASE_READS),
  records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({ outcome: "ok", value: RECORDS }),
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tree: { tracked, unchecked: [], declaredConfigRoots: [] },
      nestedRepositories: [],
      unmatchedExcludes: [],
      fixtureFiles: [],
    },
  }),
  engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({ outcome: "ok", value: [RUN] }),
  projections: vi.fn<VersionTwoStages["projections"]>(),
  renamed: vi
    .fn<VersionTwoStages["renamed"]>()
    .mockReturnValue({ measured: "yes", renamed: new Map() }),
  touched: vi
    .fn<VersionTwoStages["touched"]>()
    .mockReturnValue({ measured: "yes", paths: new Set() }),
  ...request,
});

const CONFIGURED_PLAN: VersionTwoPlan = {
  assessment: { forfeiture: "this-run" },
  reportOutput: "actionable",
  measuring: "when-debt-held",
};

const PLAN_COMPARING_COUNTS: VersionTwoPlan = {
  assessment: { forfeiture: "no-new-findings" },
  reportOutput: "actionable",
  measuring: "when-debt-held",
};

const createCastDebtBaselined = (request: {
  readonly debtFile: RepoPath;
  readonly sourceFile: RepoPath;
}): RecordsReading => {
  const placed = {
    place: { file: request.debtFile, index: 0 },
    record: {
      kind: "debt",
      symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      reach: {
        reaches: "one-check",
        check: {
          name: "cast-expressions",
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        },
      },
      file: request.sourceFile,
      findings: 1,
      holding: { held: "stated" },
    },
  } as const;
  return { ...RECORDS, records: [placed], base: { measured: "yes", placements: [placed] } };
};

const createTeamSelection = (request: {
  readonly edition: Edition;
  readonly castCheck: Check;
  readonly ruleSet: TeamRuleSet;
}): NamedSettingsReading["selection"] => ({
  ...UNSELECTED_SETTINGS.selection,
  selected: [
    {
      address: { ruleSet: request.ruleSet, check: HIT.check },
      check: request.castCheck,
      exceptions: "allowed",
      binding: {
        address: HIT.check,
        ruleSet: request.ruleSet,
        engine: "eslint",
        anchor: { kind: "file" },
        pieceRoot: "/install/pieces",
        settings: {},
        checkSettings: {},
        checkOptions: { kind: "piece" },
        edition: request.edition,
      },
      editions: { declared: [request.edition], default: request.edition, latest: request.edition },
    },
  ],
});

describe("runVersionTwo", () => {
  it("names in the report each folder the tree found with its own hone.config.json", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const nested = createRepoPath("packages/web");
    assert(nested.outcome === "ok");
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [nested.value],
          unmatchedExcludes: [],
          fixtureFiles: [],
        },
      }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    expect(run).toMatchObject({
      outcome: "ok",
      value: { report: { "nested-repositories": [nested.value] } },
    });
  });

  it("reports the findings the engines raised, with the catalogue and the planned output", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({ entries: ["src/a.ts", "dist"] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [source, dist] = paths.value;
    const hit: BoundCheckHit = { ...HIT, file: source };
    const settings = createSettings({
      clockSources,
      testBodyLogic,
      edition: firstEdition.value,
      castExpressions,
    });
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: { ...settings, selection: { ...settings.selection, excluded: [dist] } },
      }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [{ ...RUN, hits: [hit], measured: [hit] }],
      }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    expect(run).toMatchObject({
      outcome: "ok",
      value: {
        catalogue: reportCatalogue,
        output: "actionable",
        report: {
          excluded: ["dist"],
          findings: [{ ...hit, mechanism: ESLINT, ruleSet: TOOL_RULE_SET }],
          symptoms: [{ ruleSet: TOOL_RULE_SET, name: "claimed-type" }],
        },
      },
    });
  });

  it("passes the planned forfeiture to the touched stage and returns the planned output", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const touched = vi.fn<VersionTwoStages["touched"]>().mockReturnValue({ measured: "elsewhere" });
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      touched,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({
      stages,
      inputs: inputs.value,
      plan: {
        assessment: { forfeiture: "elsewhere" },
        reportOutput: "counts",
        measuring: "when-debt-held",
      },
    });

    expect(run).toMatchObject({ outcome: "ok", value: { output: "counts" } });
    expect(touched.mock.calls).toEqual([
      [
        {
          scope: { forfeiture: "elsewhere" },
          records: RECORDS,
          renamed: { measured: "yes", renamed: new Map() },
          changes: BASE_READS.changes,
          comparability: BASE_READS.comparability,
        },
      ],
    ]);
  });

  it("hands back the touched set it measured once, and the measuring it was asked for reaches the stage", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const measured = { measured: "yes", paths: new Set([source.value]) } as const;
    const touched = vi.fn<VersionTwoStages["touched"]>().mockReturnValue(measured);
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      touched,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({
      stages,
      inputs: inputs.value,
      plan: {
        assessment: { forfeiture: "this-run" },
        reportOutput: "actionable",
        measuring: "always",
      },
    });

    expect(run).toMatchObject({ outcome: "ok", value: { touched: measured } });
    expect(touched.mock.calls).toEqual([
      [
        {
          scope: { forfeiture: "this-run", measuring: "always" },
          records: RECORDS,
          renamed: { measured: "yes", renamed: new Map() },
          changes: BASE_READS.changes,
          comparability: BASE_READS.comparability,
        },
      ],
    ]);
  });

  it("forfeits a touched file's debt in the report while the engines, and so the projection, still read it as answering the file", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: ["src/a.ts", "hone-records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, debtFile] = paths.value;
    const hit: BoundCheckHit = { ...HIT, file: source };
    const debt = createClaimedTypeDebt({ debtFile, sourceFile: source });
    const engines = vi
      .fn<VersionTwoStages["engines"]>()
      .mockResolvedValue({ outcome: "ok", value: [{ ...RUN, hits: [hit], measured: [hit] }] });
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({ outcome: "ok", value: debt }),
      engines,
      touched: vi
        .fn<VersionTwoStages["touched"]>()
        .mockReturnValue({ measured: "yes", paths: new Set([source]) }),
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    expect(engines.mock.calls).toMatchObject([[{ records: debt }]]);
    expect(run).toMatchObject({
      outcome: "ok",
      value: {
        report: {
          findings: [{ ...hit, mechanism: ESLINT, ruleSet: TOOL_RULE_SET }],
          answered: [],
          forfeited: debt.records,
        },
      },
    });
  });

  it.each<{
    readonly planned: string;
    readonly assessment: VersionTwoPlan["assessment"];
    readonly forfeited: (records: RecordsReading["records"]) => RecordsReading["records"];
  }>([
    {
      planned: "counts some checks and not the debt's, forfeits",
      assessment: { forfeiture: "no-new-findings", counted: LOOP_COUNTED },
      forfeited: (records) => records,
    },
    {
      planned: "counts every check, holds to its count",
      assessment: { forfeiture: "no-new-findings" },
      forfeited: () => [],
    },
  ])(
    "when the run under no-new-findings $planned a touched file's debt",
    async ({ assessment, forfeited }) => {
      const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [clockSources, testBodyLogic, castExpressions] = addresses.value;
      const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
      assert(baseCommit.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const paths = everyOk({
        entries: ["src/a.ts", "hone-records/debt/claimed-type.json"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [source, debtFile] = paths.value;
      const debt = createClaimedTypeDebt({ debtFile, sourceFile: source });
      const expectedForfeited = forfeited(debt.records);
      const stages = createStubStages({
        clockSources,
        testBodyLogic,
        castExpressions,
        edition: firstEdition.value,
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: debt }),
        touched: vi
          .fn<VersionTwoStages["touched"]>()
          .mockReturnValue({ measured: "yes", paths: new Set([source]) }),
        baseCommit: baseCommit.value,
      });
      const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
      assert(inputs.outcome === "ok", "inputs are available");

      const run = await runVersionTwo({
        stages,
        inputs: inputs.value,
        plan: { assessment, reportOutput: "actionable", measuring: "when-debt-held" },
      });

      expect(run).toMatchObject({
        outcome: "ok",
        value: { report: { forfeited: expectedForfeited } },
      });
    },
  );

  it("lists debt on a declared generated file stale as file-generated for a check that reads generated", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: ["src/a.ts", "hone-records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, debtFile] = paths.value;
    const placed = {
      place: { file: debtFile, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "whole-symptom" },
        file: source,
        holding: { held: "stated" },
      },
    } as const;
    const settings = createSettings({
      clockSources,
      testBodyLogic,
      edition: firstEdition.value,
      castExpressions,
    });
    const [selected] = settings.selection.selected;
    assert(selected !== undefined, "the cast check is selected");
    const reading: NamedSettingsReading = {
      ...settings,
      conventions: {
        ...DEFAULT_CONVENTIONS,
        generated: [{ files: ["src"], outsideParty: "openapi" }],
      },
      selection: {
        ...settings.selection,
        selected: [{ ...selected, binding: { ...selected.binding, conventions: ["generated"] } }],
      },
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      baseCommit: baseCommit.value,
      tracked: [source],
      settings: () => ({ outcome: "ok", value: reading }),
      records: () => ({ outcome: "ok", value: { ...RECORDS, records: [placed] } }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    expect(run).toMatchObject({
      outcome: "ok",
      value: {
        report: { stale: [{ kind: "record", record: { placed, reason: "file-generated" } }] },
      },
    });
  });

  it("lists the declared fixture folders the tree found files in, and debt on one stale as file-fixture", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: [
        "src/testdata/order.ts",
        "src/testdata",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [orderFixture, fixtureFolder, debtFile] = paths.value;
    const debt = createClaimedTypeDebt({ debtFile, sourceFile: orderFixture });
    const settings = createSettings({
      clockSources,
      testBodyLogic,
      edition: firstEdition.value,
      castExpressions,
    });
    const reading: NamedSettingsReading = {
      ...settings,
      conventions: { ...DEFAULT_CONVENTIONS, fixtures: ["testdata"] },
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      baseCommit: baseCommit.value,
      settings: () => ({ outcome: "ok", value: reading }),
      records: () => ({ outcome: "ok", value: debt }),
      tree: () => ({
        outcome: "ok",
        value: {
          tree: { tracked: [], unchecked: [orderFixture], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [],
          fixtureFiles: [orderFixture],
        },
      }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    expect(run).toMatchObject({
      outcome: "ok",
      value: {
        report: {
          fixtures: [{ folder: fixtureFolder, files: 1 }],
          stale: [{ kind: "record", record: { placed: debt.records[0], reason: "file-fixture" } }],
        },
      },
    });
  });

  it("judges the records at the paths git moved them to, refusing each where it is held, and counts both paths as changed", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: ["src/a.ts", "hone-records/debt/claimed-type.json", "src/basket.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, debtFile, basket] = paths.value;
    const held = {
      place: { file: debtFile, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "whole-symptom" },
        file: basket,
        holding: { held: "stated" },
      },
    } as const;
    const onDisk: RecordsReading = {
      ...RECORDS,
      records: [held],
      base: { measured: "yes", placements: [held] },
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      records: () => ({ outcome: "ok", value: onDisk }),
      renamed: () => ({
        measured: "yes",
        renamed: new Map([[source, { basePath: basket, content: "edited" }]]),
      }),
      touched: () => ({ measured: "yes", paths: new Set([source]) }),
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });
    assert(run.outcome === "ok", "the run completes");

    expect({
      moved: run.value.moved,
      changed: run.value.changed,
      forfeited: run.value.report.forfeited,
      refused: run.value.report.refused,
    }).toEqual({
      moved: [{ place: held.place, file: source }],
      changed: new Set([source, basket]),
      forfeited: [{ place: held.place, record: { ...held.record, file: source } }],
      refused: [{ place: held.place, refusals: [{ kind: "held-at-moved-path", movedTo: source }] }],
    });
  });

  it("measures the records moved by git with the files as they are", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = createSettings({
      clockSources,
      testBodyLogic,
      edition: firstEdition.value,
      castExpressions,
    });
    const paths = everyOk({
      entries: ["src/a.ts", "hone-records/debt/claimed-type.json", "src/basket.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [source, debtFile, basket] = paths.value;
    const debtAtBase = {
      place: { file: debtFile, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "whole-symptom" },
        file: basket,
        holding: { held: "stated" },
      },
    } as const;
    const onDisk: RecordsReading = {
      ...RECORDS,
      records: [debtAtBase],
      base: { measured: "yes", placements: [debtAtBase] },
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: settings }),
      records: () => ({ outcome: "ok", value: onDisk }),
      renamed: () => ({
        measured: "yes",
        renamed: new Map([[source, { basePath: basket, content: "edited" }]]),
      }),
      touched: () => ({ measured: "yes", paths: new Set([source]) }),
      tracked: [source],
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    expect(stages.engines).toHaveBeenCalledExactlyOnceWith({
      settings,
      records: onDisk,
      tree: { tracked: [source], unchecked: [], declaredConfigRoots: [] },
      checks: STAGE_CHECKS,
      readChangedFiles: BASE_READS.changedFiles,
    });
  });

  it("hands on the records it read at the paths git moved them to, so a command after it reads them no more", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: ["hone-records/debt/claimed-type.json", "src/basket.ts", "src/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [debtFile, basketFile, source] = paths.value;
    const debtAtBase = {
      place: { file: debtFile, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "whole-symptom" },
        file: basketFile,
        holding: { held: "stated" },
      },
    } as const;
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...RECORDS,
          records: [debtAtBase],
          base: { measured: "yes", placements: [debtAtBase] },
        },
      }),
      renamed: vi.fn<VersionTwoStages["renamed"]>().mockReturnValue({
        measured: "yes",
        renamed: new Map([[source, { basePath: basketFile, content: "edited" }]]),
      }),
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok", "the run completes");
    expect(run.value.records).toEqual([
      { place: debtAtBase.place, record: { ...debtAtBase.record, file: source } },
    ]);
  });

  it("asks the settings and the records with the catalogue, and the engines with everything read", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const settings = createSettings({
      clockSources,
      testBodyLogic,
      edition: firstEdition.value,
      castExpressions,
    });
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      tracked: [source.value],
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: settings }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    const settingsCalls = vi.mocked(stages.settings).mock.calls;
    const baseCalls = vi.mocked(stages.base).mock.calls;
    const readsCalls = vi.mocked(stages.reads).mock.calls;
    const recordsCalls = vi.mocked(stages.records).mock.calls;
    const renamedCalls = vi.mocked(stages.renamed).mock.calls;
    const enginesCalls = vi.mocked(stages.engines).mock.calls;

    expect({
      settings: settingsCalls,
      base: baseCalls,
      reads: readsCalls,
      records: recordsCalls,
      renamed: renamedCalls,
      engines: enginesCalls,
    }).toEqual({
      settings: [[{ catalogue: reportCatalogue }]],
      base: [
        [{ request: { kind: "commit", revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" } }],
      ],
      reads: [[{ base: { measured: "yes", commit: baseCommit.value, provenance: "in-history" } }]],
      records: [
        [
          {
            catalogue: reportCatalogue,
            content: settings.content,
            recordsAtBase: BASE_READS.records,
          },
        ],
      ],
      renamed: [[{ renamedSinceBase: BASE_READS.renamed }]],
      engines: [
        [
          {
            settings,
            records: RECORDS,
            tree: { tracked: [source.value], unchecked: [], declaredConfigRoots: [] },
            checks: STAGE_CHECKS,
            readChangedFiles: BASE_READS.changedFiles,
          },
        ],
      ],
    });
  });

  it("fails naming the symptom a check names and no catalogue holds, and runs no engine", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const unheld: SymptomCatalogue = {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [],
      clauses: [],
      checks: [
        {
          name: "clock-sources",
          symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
          page: "date-used-directly/clock-sources.md",
          engines: [WALKER],
          forms: [],
          findingSpecifics: [],
        },
      ],
      namedBans: [],
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "ok", value: unheld }),
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...UNSELECTED_SETTINGS,
          content: createRuleContent({
            catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: unheld }],
          }),
        },
      }),
      baseCommit: baseCommit.value,
    });

    const run = createVersionTwoInputs({ stages, requested: GIVEN_BASE });

    const enginesCalls = vi.mocked(stages.engines).mock.calls;

    expect({ run, engines: enginesCalls }).toEqual({
      run: {
        outcome: "failed",
        error: {
          context: "shared",
          failure: {
            kind: "symptom-unheld",
            symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
          },
        },
      },
      engines: [],
    });
  });

  it("fails with the base the base stage refused, and reads nothing at a base", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const reads = vi.fn<VersionTwoStages["reads"]>();
    const records = vi.fn<VersionTwoStages["records"]>();
    const stages: VersionTwoStages = {
      catalogue: () => ({ outcome: "ok", value: reportCatalogue }),
      settings: () => ({
        outcome: "ok",
        value: createSettings({
          clockSources,
          testBodyLogic,
          edition: firstEdition.value,
          castExpressions,
        }),
      }),
      base: () => ({
        outcome: "failed",
        error: { kind: "default-branch-unreadable", remote: "origin" },
      }),
      reads,
      records,
      tree: vi.fn<VersionTwoStages["tree"]>(),
      engines: vi.fn<VersionTwoStages["engines"]>(),
      projections: vi.fn<VersionTwoStages["projections"]>(),
      renamed: vi.fn<VersionTwoStages["renamed"]>(),
      touched: vi.fn<VersionTwoStages["touched"]>(),
    };

    const inputs = createVersionTwoInputs({
      stages,
      requested: { kind: "given", base: { kind: "target", target: "refs/remotes/origin/HEAD" } },
    });

    expect({ inputs, reads: reads.mock.calls, records: records.mock.calls }).toEqual({
      inputs: {
        outcome: "failed",
        error: {
          context: "change",
          failure: { kind: "default-branch-unreadable", remote: "origin" },
        },
      },
      reads: [],
      records: [],
    });
  });

  it("hands back the base it resolved with the run", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const stages: VersionTwoStages = {
      catalogue: () => ({ outcome: "ok", value: reportCatalogue }),
      settings: () => ({
        outcome: "ok",
        value: createSettings({
          clockSources,
          testBodyLogic,
          edition: firstEdition.value,
          castExpressions,
        }),
      }),
      base: () => ({
        outcome: "ok",
        value: {
          measured: "yes",
          commit: baseCommit.value,
          provenance: "branch-point",
          target: "refs/remotes/origin/HEAD",
        },
      }),
      reads: () => BASE_READS,
      records: () => ({ outcome: "ok", value: RECORDS }),
      tree: () => ({
        outcome: "ok",
        value: {
          tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [],
          fixtureFiles: [],
        },
      }),
      engines: () => Promise.resolve({ outcome: "ok", value: [RUN] }),
      projections: vi.fn<VersionTwoStages["projections"]>(),
      renamed: () => ({ measured: "yes", renamed: new Map() }),
      touched: () => ({ measured: "yes", paths: new Set() }),
    };
    const inputs = createVersionTwoInputs({
      stages,
      requested: { kind: "given", base: { kind: "target", target: "refs/remotes/origin/HEAD" } },
    });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok", "the run completes");

    expect(run.value.base).toEqual({
      measured: "yes",
      commit: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e",
      provenance: "branch-point",
      target: "refs/remotes/origin/HEAD",
    });
  });

  it("fails with the catalogue's failure and reads nothing more when the catalogue cannot be read", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "failed", error: CATALOGUE_UNREAD }),
      baseCommit: baseCommit.value,
    });

    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });

    const settingsCalls = vi.mocked(stages.settings).mock.calls;

    expect(inputs).toEqual({
      outcome: "failed",
      error: CATALOGUE_UNREAD,
    });
    expect(settingsCalls).toEqual([]);
  });

  it("fails with the base's refusal and reads no records when the target cannot be resolved", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      base: vi.fn<VersionTwoStages["base"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "target-without-merge-base", target: "refs/remotes/origin/HEAD" },
      }),
      baseCommit: baseCommit.value,
    });

    const inputs = createVersionTwoInputs({
      stages,
      requested: {
        kind: "given",
        base: { kind: "target", target: "refs/remotes/origin/HEAD" },
      },
    });

    const recordsCalls = vi.mocked(stages.records).mock.calls;

    expect({ inputs, records: recordsCalls }).toEqual({
      inputs: {
        outcome: "failed",
        error: {
          context: "change",
          failure: { kind: "target-without-merge-base", target: "refs/remotes/origin/HEAD" },
        },
      },
      records: [],
    });
  });

  it("resolves the base the target key names when no option names one, carrying that request on", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...createSettings({
            clockSources,
            testBodyLogic,
            edition: firstEdition.value,
            castExpressions,
          }),
          target: "origin/main",
        },
      }),
      baseCommit: baseCommit.value,
    });

    const inputs = createVersionTwoInputs({
      stages,
      requested: {
        kind: "configured",
        fallback: { kind: "target", target: "refs/remotes/origin/HEAD" },
      },
    });
    assert(inputs.outcome === "ok", "inputs are available");

    const resolvedCalls = vi.mocked(stages.base).mock.calls;

    expect({
      resolved: resolvedCalls,
      request: inputs.value.request,
    }).toEqual({
      resolved: [[{ request: { kind: "target", target: "origin/main" } }]],
      request: { kind: "target", target: "origin/main" },
    });
  });

  it("follows renames from the resolved base and measures the touched set from it under no-new-findings", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const touched = vi.fn<VersionTwoStages["touched"]>().mockReturnValue({ measured: "elsewhere" });
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      touched,
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await runVersionTwo({
      stages,
      inputs: inputs.value,
      plan: {
        assessment: { forfeiture: "no-new-findings" },
        reportOutput: "actionable",
        measuring: "when-debt-held",
      },
    });

    const renamedCalls = vi.mocked(stages.renamed).mock.calls;

    expect({
      renamed: renamedCalls,
      touched: touched.mock.calls,
    }).toEqual({
      renamed: [[{ renamedSinceBase: BASE_READS.renamed }]],
      touched: [
        [
          {
            scope: { forfeiture: "no-new-findings" },
            records: RECORDS,
            renamed: { measured: "yes", renamed: new Map() },
            changes: BASE_READS.changes,
            comparability: BASE_READS.comparability,
          },
        ],
      ],
    });
  });

  it("fails with the settings' failure and runs no engine when the settings cannot be read", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "failed", error: SETTINGS_ABSENT }),
      baseCommit: baseCommit.value,
    });

    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });

    const enginesCalls = vi.mocked(stages.engines).mock.calls;

    expect(inputs).toEqual({
      outcome: "failed",
      error: SETTINGS_ABSENT,
    });
    expect(enginesCalls).toEqual([]);
  });

  it("fails with the records' failure when the records cannot be read", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const notes = createRepoPath("hone-records/notes.txt");
    assert(notes.outcome === "ok");
    const refused: RunLoadFailure = {
      context: "records",
      failure: {
        kind: "records-documents",
        refusals: [{ kind: "not-a-records-file", file: notes.value }],
      },
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "failed", error: refused }),
      baseCommit: baseCommit.value,
    });

    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });

    expect(inputs).toEqual({
      outcome: "failed",
      error: refused,
    });
  });

  it("fails with the tree's failure and runs no engine when a declared config root holds no tracked file", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const webRoot = createRepoPath("packages/web");
    assert(webRoot.outcome === "ok");
    const untracked: RunLoadFailure = {
      context: "shared",
      failure: { kind: "config-root-untracked", root: webRoot.value },
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      tree: vi
        .fn<VersionTwoStages["tree"]>()
        .mockReturnValue({ outcome: "failed", error: untracked }),
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    const enginesCalls = vi.mocked(stages.engines).mock.calls;

    expect(run).toEqual({
      outcome: "failed",
      error: untracked,
    });
    expect(enginesCalls).toEqual([]);
  });

  it("fails with the engines' failure", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failure: { kind: "tool-failed", detail: "ESLint could not check the file" },
      },
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "failed", error: failure }),
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    expect(run).toEqual({
      outcome: "failed",
      error: failure,
    });
  });
});

describe("measureEngines", () => {
  it("hands back the engines' runs with everything it read to run them", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const clauses = { clockSources, testBodyLogic, castExpressions };
    const { reportCatalogue, clockCheck, testBodyCheck, castCheck } = createReportFixtures(clauses);
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const settings = createSettings({
      clockSources,
      testBodyLogic,
      edition: firstEdition.value,
      castExpressions,
    });
    const stages = createStubStages({
      ...clauses,
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      tracked: [source.value],
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: settings }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");
    const noPaths = { unmatchedExcludes: [], nestedRepositories: [], fixtureFiles: [] };

    const measured = await measureEngines({ stages, inputs: inputs.value });

    expect(measured).toEqual({
      outcome: "ok",
      value: {
        catalogue: reportCatalogue,
        settings,
        request: { kind: "commit", revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" },
        base: { measured: "yes", commit: baseCommit.value, provenance: "in-history" },
        reads: BASE_READS,
        records: RECORDS,
        tree: { tracked: [source.value], unchecked: [], declaredConfigRoots: [] },
        ...noPaths,
        checks: STAGE_CHECKS,
        content: inputs.value.content,
        engines: {
          checks: [
            { ...clockCheck, heldSymptom: DATE_USED_DIRECTLY },
            { ...testBodyCheck, heldSymptom: BRANCH_IN_A_TEST },
            { ...castCheck, heldSymptom: CLAIMED_TYPE },
          ],
          checkOnEngine: expect.any(Function),
        },
        runs: [RUN],
      },
    });
  });

  it("asks no touched set while it measures the engines", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await measureEngines({ stages, inputs: inputs.value });

    const touchedCalls = vi.mocked(stages.touched).mock.calls;

    expect(touchedCalls).toEqual([]);
  });

  it("hands the engines the base's read of the changed files, unread", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await measureEngines({ stages, inputs: inputs.value });

    expect(stages.engines).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ readChangedFiles: BASE_READS.changedFiles }),
    );
    expect(BASE_READS.changedFiles).not.toHaveBeenCalled();
  });

  it("fails with the engines' failure", async () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failure: { kind: "team-config-unloadable", detail: "eslint.config.mjs threw" },
      },
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      engines: vi
        .fn<VersionTwoStages["engines"]>()
        .mockResolvedValue({ outcome: "failed", error: failure }),
      baseCommit: baseCommit.value,
    });

    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const measured = await measureEngines({ stages, inputs: inputs.value });

    expect(measured).toEqual({ outcome: "failed", error: failure });
  });
});

describe("mapInputsToForfeiture", () => {
  it.each<{
    readonly kept: string;
    readonly requested: AssessmentRequest["forfeiture"];
    readonly forfeiture: OverrideForfeiture | undefined;
  }>([
    { kept: "drops", requested: "elsewhere", forfeiture: undefined },
    { kept: "keeps", requested: undefined, forfeiture: "no-new-findings" },
  ])(
    "$kept each check's forfeiture override when the run names the forfeiture $requested",
    ({ requested, forfeiture }) => {
      const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [clockSources, testBodyLogic, castExpressions] = addresses.value;
      const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
      assert(baseCommit.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const settings = createSettings({
        clockSources,
        testBodyLogic,
        edition: firstEdition.value,
        castExpressions,
      });
      const [selected] = settings.selection.selected;
      assert(selected !== undefined, "the cast check is selected");
      const stages = createStubStages({
        clockSources,
        testBodyLogic,
        castExpressions,
        baseCommit: baseCommit.value,
        edition: firstEdition.value,
        settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
          outcome: "ok",
          value: {
            ...settings,
            selection: {
              ...settings.selection,
              selected: [{ ...selected, forfeiture: "no-new-findings" }],
            },
          },
        }),
      });
      const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
      assert(inputs.outcome === "ok", "inputs are available");

      const under = mapInputsToForfeiture({
        inputs: inputs.value,
        requested: { forfeiture: requested },
      });

      const [check] = under.settings.selection.selected;
      assert(check !== undefined, "the cast check stays selected");
      expect(check.forfeiture).toBe(forfeiture);
    },
  );
});

describe("createVersionTwoInputs rule content", () => {
  it.each([
    {
      name: "holds a team's case under the team's own rule set",
      lookIn: "team",
      found: {
        outcome: "ok",
        value: {
          ruleSet: { name: "acme" },
          name: "keeps-state",
          title: "Keeps state",
          standing: "accepted",
          owes: [],
        },
      },
    },
    {
      name: "answers no team case as Hone's",
      lookIn: "hone",
      found: {
        outcome: "failed",
        error: { kind: "case-unheld", case: { ruleSet: TOOL_RULE_SET, name: "keeps-state" } },
      },
    },
  ] as const)("$name", ({ lookIn, found: expected }) => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = createSettings({
      clockSources,
      testBodyLogic,
      edition: firstEdition.value,
      castExpressions,
    });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const teamCase: Case = {
      ruleSet: { name: acmeName.value },
      name: "keeps-state",
      title: "Keeps state",
      standing: "accepted",
      owes: [],
    };
    const teamCatalogue = { ...reportCatalogue, symptoms: [], checks: [], cases: [teamCase] };
    const externalCatalogues = [{ ruleSet: { name: acmeName.value }, catalogue: teamCatalogue }];
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...settings,
          content: createRuleContent({
            catalogues: [
              { ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue },
              ...externalCatalogues,
            ],
          }),
          externalCatalogues,
        },
      }),
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");
    const ruleSets = { team: { name: acmeName.value }, hone: TOOL_RULE_SET };

    const found = inputs.value.content.case({ ruleSet: ruleSets[lookIn], name: "keeps-state" });

    expect(found).toStrictEqual(expected);
  });
});

describe("readSettledCatalogue", () => {
  it("holds a team's symptoms and checks beside Hone's, and reads no records", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { reportCatalogue } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = createSettings({
      clockSources,
      testBodyLogic,
      edition: firstEdition.value,
      castExpressions,
    });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamSymptom: Symptom = { ...CLAIMED_TYPE, ruleSet: acme, name: "team-cast" };
    const teamCatalogue: SymptomCatalogue = {
      ...reportCatalogue,
      symptoms: [teamSymptom],
      checks: [],
    };
    const externalCatalogues = [{ ruleSet: acme, catalogue: teamCatalogue }];
    const settledSettings: NamedSettingsReading = {
      ...settings,
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }, ...externalCatalogues],
      }),
      externalCatalogues,
    };
    const stages = createStubStages({
      clockSources,
      testBodyLogic,
      castExpressions,
      edition: firstEdition.value,
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: settledSettings }),
      baseCommit: baseCommit.value,
    });

    const catalogue = readSettledCatalogue({ stages });

    const recordsCalls = vi.mocked(stages.records).mock.calls;

    expect(catalogue).toMatchObject({
      outcome: "ok",
      value: {
        catalogue: { symptoms: [...reportCatalogue.symptoms, teamSymptom] },
        settings: settledSettings,
      },
    });
    expect(recordsCalls).toEqual([]);
  });
});

it("compares a change to hone.config.json under the head settings, refusing only a selection of no checks", async () => {
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
  assert(baseCommit.outcome === "ok");
  const landingRevisionCommit = createCommit("5e1f005e1f005e1f005e1f005e1f005e1f005e1f");
  assert(landingRevisionCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const config = createRepoPath("hone.config.json");
  assert(config.outcome === "ok");
  const touched = vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
    measured: "pinned-ancestor",
    paths: new Set([config.value]),
    landingRevision: landingRevisionCommit.value,
  });
  const stages = createStubStages({
    clockSources,
    testBodyLogic,
    castExpressions,
    edition: firstEdition.value,
    touched,
    settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
      outcome: "ok",
      value: {
        ...UNSELECTED_SETTINGS,
        content: createRuleContent({
          catalogues: [
            {
              ruleSet: TOOL_RULE_SET,
              catalogue: createReportFixtures({ clockSources, testBodyLogic, castExpressions })
                .reportCatalogue,
            },
          ],
        }),
      },
    }),
    engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({ outcome: "ok", value: [] }),
    baseCommit: baseCommit.value,
  });

  const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
  assert(inputs.outcome === "ok", "inputs are available");

  const run = await runVersionTwo({
    stages,
    inputs: inputs.value,
    plan: PLAN_COMPARING_COUNTS,
  });

  expect(run).toMatchObject({
    outcome: "ok",
    value: {
      report: {
        debtComparison: {
          revision: "5e1f005e1f005e1f005e1f005e1f005e1f005e1f",
          issues: [{ kind: "no-checks" }],
        },
      },
    },
  });
});

it("compares a selected check from a team rule set like one shipped with Hone", async () => {
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { castCheck, reportCatalogue } = createReportFixtures({
    clockSources,
    testBodyLogic,
    castExpressions,
  });
  const base = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
  assert(base.outcome === "ok");
  const landingRevisionCommit = createCommit("5e1f005e1f005e1f005e1f005e1f005e1f005e1f");
  assert(landingRevisionCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const edition = firstEdition.value;
  const acmeName = createRuleSetName("acme");
  assert(acmeName.outcome === "ok");
  const ruleSet = { name: acmeName.value };
  const selection = createTeamSelection({ edition, castCheck, ruleSet });
  const settings = vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
    outcome: "ok",
    value: {
      ...UNSELECTED_SETTINGS,
      content: createRuleContent({
        catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: reportCatalogue }],
      }),
      selection,
    },
  });
  const source = createRepoPath("src/a.ts");
  assert(source.outcome === "ok");
  const hit: BoundCheckHit = { ...HIT, file: source.value };
  const engines = vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
    outcome: "ok",
    value: [{ ...RUN, measured: [hit] }],
  });
  const touched = vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
    measured: "pinned-ancestor",
    paths: new Set(),
    landingRevision: landingRevisionCommit.value,
  });
  const stages = createStubStages({
    clockSources,
    testBodyLogic,
    castExpressions,
    baseCommit: base.value,
    edition,
    settings,
    engines,
    touched,
  });
  const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
  assert(inputs.outcome === "ok", "inputs are available");

  const run = await runVersionTwo({
    stages,
    inputs: inputs.value,
    plan: PLAN_COMPARING_COUNTS,
  });

  expect(run).toMatchObject({
    outcome: "ok",
    value: { report: { debtComparison: { issues: [] } } },
  });
});

it("reads the landing directives of each debt pair on a touched file under no-new-findings, and baselines the pair they make file-wide", async () => {
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const base = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
  assert(base.outcome === "ok");
  const landingRevisionCommit = createCommit("5e1f005e1f005e1f005e1f005e1f005e1f005e1f");
  assert(landingRevisionCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const paths = everyOk({
    entries: ["src/a.ts", "hone-records/debt/claimed-type.json"] as const,
    resolve: createRepoPath,
  });
  assert(paths.outcome === "ok");
  const [source, debtFile] = paths.value;
  const landing = vi
    .fn<BaseReads["landing"]>()
    .mockResolvedValue([
      { check: HIT.check, file: source, ruleSet: HIT.ruleSet, landing: "file-wide" },
    ]);
  const stages = createStubStages({
    clockSources,
    testBodyLogic,
    castExpressions,
    baseCommit: base.value,
    edition: firstEdition.value,
    reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({ ...BASE_READS, landing }),
    records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
      outcome: "ok",
      value: createCastDebtBaselined({ debtFile, sourceFile: source }),
    }),
    touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
      measured: "pinned-ancestor",
      paths: new Set([source]),
      landingRevision: landingRevisionCommit.value,
    }),
  });
  const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
  assert(inputs.outcome === "ok", "inputs are available");

  const run = await runVersionTwo({ stages, inputs: inputs.value, plan: PLAN_COMPARING_COUNTS });
  assert(run.outcome === "ok", "the run completes");
  assert(run.value.report.judged === "counted-debt", "the run compares counts");

  expect({ asked: landing.mock.calls, baselined: run.value.report.baselined }).toEqual({
    asked: [
      [
        {
          pairs: [{ check: HIT.check, file: source, landingFile: source, ruleSet: HIT.ruleSet }],
          bindings: [{ ...CAST_BINDING, edition: firstEdition.value }],
          checks: STAGE_CHECKS,
        },
      ],
    ],
    baselined: [{ check: HIT.check, file: source }],
  });
});

it.each([
  {
    case: "under this-run forfeiture",
    plan: CONFIGURED_PLAN,
    touched: (request: {
      readonly source: RepoPath;
      readonly landingRevision: Commit;
    }): TouchedSet => ({
      measured: "pinned-ancestor",
      paths: new Set([request.source]),
      landingRevision: request.landingRevision,
    }),
  },
  {
    case: "under no-new-findings without a pinned landing",
    plan: PLAN_COMPARING_COUNTS,
    touched: (request: { readonly source: RepoPath }): TouchedSet => ({
      measured: "yes",
      paths: new Set([request.source]),
    }),
  },
] as const)("reads no landing directives $case", async ({ plan, touched }) => {
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const base = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
  assert(base.outcome === "ok");
  const landingRevisionCommit = createCommit("5e1f005e1f005e1f005e1f005e1f005e1f005e1f");
  assert(landingRevisionCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const source = createRepoPath("src/a.ts");
  assert(source.outcome === "ok");
  const landing = vi.fn<BaseReads["landing"]>().mockResolvedValue([]);
  const stages = createStubStages({
    clockSources,
    testBodyLogic,
    castExpressions,
    baseCommit: base.value,
    edition: firstEdition.value,
    reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({ ...BASE_READS, landing }),
    touched: vi
      .fn<VersionTwoStages["touched"]>()
      .mockReturnValue(
        touched({ source: source.value, landingRevision: landingRevisionCommit.value }),
      ),
  });
  const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
  assert(inputs.outcome === "ok", "inputs are available");

  const run = await runVersionTwo({ stages, inputs: inputs.value, plan });

  expect({ outcome: run.outcome, asked: landing.mock.calls }).toEqual({ outcome: "ok", asked: [] });
});

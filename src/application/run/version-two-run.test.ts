import { assert, describe, expect, it, vi } from "vitest";

import { createRuleContent } from "../../domain/language-layer/rule-content.ts";
import { createToolRuleSetInEffect } from "../../domain/language-layer/rule-sets-in-effect.ts";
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
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import type { RequestedBase } from "../../domain/repository/base-request.ts";
import type { Commit } from "../../domain/repository/commit-types.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { VendoredFolderChange } from "../../domain/repository/vendored-changes.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding, LintCheckBinding } from "../../domain/runner/check-binding.ts";
import type { BoundCheckHit } from "../../domain/runner/check-observations.ts";
import type { AssessmentRequest, OverrideForfeiture } from "../../domain/settings/assessment.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import type { BaseReads } from "../ports/base-reads.ts";
import type { EngineCheck, NamedEngineRun } from "../ports/engine/engine-run.ts";
import type { NamedSettingsReading } from "./settings/read-settings.ts";
import type { ToolRuleContent } from "./tool-catalogue.ts";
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
} satisfies Check;

const TEST_BODY_CHECK = {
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
} satisfies Check;

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Check;

const createReportFixtures = () => {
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
    reviewOnlyChecks: [],
    checks: [CLOCK_CHECK, TEST_BODY_CHECK, CAST_CHECK],
    namedBans: [{ outsideDependency: "lodash" }],
  };

  return { reportCatalogue };
};

const CAST_BINDING = {
  address: "claimed-type#cast-expressions",
  ruleSet: TOOL_RULE_SET,
  engine: ESLINT,
  checkOptions: { kind: "piece" },
  anchor: { kind: "file" },
  pieceRoot: "/install/pieces",
  settings: {},
  settingValues: {},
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

const createSettings = (request: { readonly edition: Edition }): NamedSettingsReading => ({
  ...UNSELECTED_SETTINGS,
  content: createRuleContent({
    catalogues: [
      {
        ruleSet: TOOL_RULE_SET,
        catalogue: createReportFixtures().reportCatalogue,
      },
    ],
  }),
  selection: {
    ...UNSELECTED_SETTINGS.selection,
    selected: [
      {
        address: { ruleSet: TOOL_RULE_SET, check: "claimed-type#cast-expressions" },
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

const EMPTY_REPORT: RunReport = {
  judged: "touched-debt",
  "nested-repositories": [],
  "not-in-git": [],
  excluded: [],
  fixtures: [],
  vendored: [],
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
        findings: 1,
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
  engine: ESLINT,
  hits: [],
  nativeExceptions: [],
  coverableKinds: [],
  projection: "current",
  coverage: { kind: "scoped", candidateFiles: [], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
};

const GIVEN_BASE: RequestedBase = {
  kind: "given",
  base: { kind: "commit", revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" },
};

const BASE_READS: BaseReads = {
  records: vi.fn<BaseReads["records"]>(),
  renamed: vi.fn<BaseReads["renamed"]>(),
  changedFiles: vi.fn<BaseReads["changedFiles"]>(),
  vendoredChanges: vi.fn<BaseReads["vendoredChanges"]>(),
  changes: vi.fn<BaseReads["changes"]>(),
  comparability: vi.fn<BaseReads["comparability"]>(),
  landing: vi.fn<BaseReads["landing"]>().mockResolvedValue([]),
};

const TOOL_RULE_CONTENT: ToolRuleContent = {
  tool: createToolRuleSetInEffect({ tool: createReportFixtures().reportCatalogue }),
  createRuleContent: vi.fn<ToolRuleContent["createRuleContent"]>(),
};

const createStubStages = ({
  baseCommit,
  edition,
  tracked = [],
  ...request
}: Partial<VersionTwoStages> & {
  readonly baseCommit: Commit;
  readonly edition: Edition;
  readonly tracked?: readonly RepoPath[];
}): VersionTwoStages => ({
  catalogue: vi.fn<VersionTwoStages["catalogue"]>().mockReturnValue({
    outcome: "ok",
    value: TOOL_RULE_CONTENT,
  }),
  settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
    outcome: "ok",
    value: createSettings({
      edition,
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
  notInGit: () => [],
  tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
    outcome: "ok",
    value: {
      tree: { tracked, unchecked: [], declaredConfigRoots: [] },
      nestedRepositories: [],
      unmatchedExcludes: [],
      unmatchedFixtures: [],
      fixtureFiles: [],
      vendoredFiles: [],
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
  typedChecks: undefined,
};

const PLAN_COMPARING_COUNTS: VersionTwoPlan = {
  assessment: { forfeiture: "no-new-findings" },
  reportOutput: "actionable",
  measuring: "when-debt-held",
  typedChecks: undefined,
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

describe("runVersionTwo", () => {
  it("names in the report each folder the tree found with its own hone.config.json", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const nested = createRepoPath("packages/web");
    assert(nested.outcome === "ok");
    const stages = createStubStages({
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      tree: vi.fn<VersionTwoStages["tree"]>().mockReturnValue({
        outcome: "ok",
        value: {
          tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [nested.value],
          unmatchedExcludes: [],
          unmatchedFixtures: [],
          fixtureFiles: [],
          vendoredFiles: [],
        },
      }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok");
    expect(run.value.report).toEqual({ ...EMPTY_REPORT, "nested-repositories": [nested.value] });
  });

  it("lists each file git does not track, read with the settings, the folders left to their own check and the files Hone writes", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = {
      nested: "packages/web",
      newFile: "src/new.ts",
      projection: "hone.eslint.d.mts",
    };
    assert(areRepoPaths(paths));
    const { nested, newFile, projection } = paths;
    const settings = createSettings({ edition: firstEdition.value });
    const notInGit = vi
      .fn<VersionTwoStages["notInGit"]>()
      .mockReturnValue([{ kind: "file", path: newFile }]);
    const stages = createStubStages({
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      settings: () => ({ outcome: "ok", value: settings }),
      notInGit,
      engines: () =>
        Promise.resolve({ outcome: "ok", value: [{ ...RUN, comparedOutputs: [projection] }] }),
      tree: () => ({
        outcome: "ok",
        value: {
          tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [nested],
          unmatchedExcludes: [],
          unmatchedFixtures: [],
          fixtureFiles: [],
          vendoredFiles: [],
        },
      }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok");
    expect(run.value.report["not-in-git"]).toEqual([{ kind: "file", path: "src/new.ts" }]);
    expect(notInGit).toHaveBeenCalledExactlyOnceWith({
      settings,
      nestedRepositories: [nested],
      projectionOutputs: [projection],
    });
  });

  it("reports the findings the engines raised, with the catalogue and the planned output", async () => {
    const { reportCatalogue } = createReportFixtures();
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const hit: BoundCheckHit = { ...HIT, file: source.value };
    const finding = { ...hit, engine: ESLINT, ruleSet: TOOL_RULE_SET };
    const settings = createSettings({ edition: firstEdition.value });
    const stages = createStubStages({
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: { ...settings, selection: { ...settings.selection, excluded: [dist.value] } },
      }),
      engines: vi.fn<VersionTwoStages["engines"]>().mockResolvedValue({
        outcome: "ok",
        value: [{ ...RUN, hits: [hit], measured: [hit] }],
      }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok");
    expect(run.value.content.symptoms).toEqual(reportCatalogue.symptoms);
    expect(run.value.output).toEqual("actionable");
    expect(run.value.report).toEqual({
      ...EMPTY_REPORT,
      excluded: [dist.value],
      findings: [finding],
      debtFindingCounts: createFindingCounts({ findings: [finding] }),
      symptoms: [{ ruleSet: TOOL_RULE_SET, name: "claimed-type" }],
    });
  });

  it("passes the planned forfeiture to the touched stage and returns the planned output", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const touched = vi.fn<VersionTwoStages["touched"]>().mockReturnValue({ measured: "elsewhere" });
    const stages = createStubStages({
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
        typedChecks: undefined,
      },
    });

    assert(run.outcome === "ok");
    expect(run.value.output).toEqual("counts");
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
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const measured = { measured: "yes", paths: new Set([source.value]) } as const;
    const touched = vi.fn<VersionTwoStages["touched"]>().mockReturnValue(measured);
    const stages = createStubStages({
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
        typedChecks: undefined,
      },
    });

    assert(run.outcome === "ok");
    expect(run.value.touched).toEqual(measured);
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
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const hit: BoundCheckHit = { ...HIT, file: source.value };
    const finding = { ...hit, engine: ESLINT, ruleSet: TOOL_RULE_SET };
    const debt = createClaimedTypeDebt({ debtFile: debtFile.value, sourceFile: source.value });
    const engines = vi
      .fn<VersionTwoStages["engines"]>()
      .mockResolvedValue({ outcome: "ok", value: [{ ...RUN, hits: [hit], measured: [hit] }] });
    const stages = createStubStages({
      edition: firstEdition.value,
      records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({ outcome: "ok", value: debt }),
      engines,
      touched: vi
        .fn<VersionTwoStages["touched"]>()
        .mockReturnValue({ measured: "yes", paths: new Set([source.value]) }),
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });
    const [engineCall] = engines.mock.calls;

    assert(run.outcome === "ok");
    assert(engineCall !== undefined, "the engines were run");
    expect(engines).toHaveBeenCalledTimes(1);
    expect(engineCall[0].answered).toEqual([
      { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: source.value },
    ]);
    expect(run.value.report).toEqual({
      ...EMPTY_REPORT,
      findings: [finding],
      forfeited: debt.records,
      debtFindingCounts: createFindingCounts({ findings: [finding] }),
      symptoms: [{ ruleSet: TOOL_RULE_SET, name: "claimed-type" }],
    });
  });

  it.each<{
    readonly planned: string;
    readonly assessment: VersionTwoPlan["assessment"];
    readonly createExpected: (
      records: readonly [RecordsReading["records"][number]],
    ) => Partial<Extract<RunReport, { readonly judged: "counted-debt" }>>;
  }>([
    {
      planned: "counts some checks and not the debt's, forfeits",
      assessment: { forfeiture: "no-new-findings", counted: LOOP_COUNTED },
      createExpected: (records) => ({ forfeited: records }),
    },
    {
      planned: "counts every check, holds to its count",
      assessment: { forfeiture: "no-new-findings" },
      createExpected: ([placed]) => ({
        stale: [{ kind: "record", record: { placed, reason: "file-gone" } }],
      }),
    },
  ])(
    "when the run under no-new-findings $planned a touched file's debt",
    async ({ assessment, createExpected }) => {
      const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
      assert(baseCommit.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const source = createRepoPath("src/a.ts");
      assert(source.outcome === "ok");
      const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
      assert(debtFile.outcome === "ok");
      const debt = createClaimedTypeDebt({ debtFile: debtFile.value, sourceFile: source.value });
      const [placed] = debt.records;
      assert.isDefined(placed);
      const expected = createExpected([placed]);
      const stages = createStubStages({
        edition: firstEdition.value,
        records: vi
          .fn<VersionTwoStages["records"]>()
          .mockReturnValue({ outcome: "ok", value: debt }),
        touched: vi
          .fn<VersionTwoStages["touched"]>()
          .mockReturnValue({ measured: "yes", paths: new Set([source.value]) }),
        baseCommit: baseCommit.value,
      });
      const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
      assert(inputs.outcome === "ok", "inputs are available");

      const run = await runVersionTwo({
        stages,
        inputs: inputs.value,
        plan: {
          assessment,
          reportOutput: "actionable",
          measuring: "when-debt-held",
          typedChecks: undefined,
        },
      });

      assert(run.outcome === "ok");
      expect(run.value.report).toEqual({
        ...EMPTY_REPORT,
        judged: "counted-debt",
        checkTotals: [],
        debtComparison: { revision: undefined, issues: [{ kind: "base-unavailable" }] },
        ...expected,
      });
    },
  );

  it("lists debt on a declared generated file stale as file-generated for a check that reads generated", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    const firstEdition = createEdition("1");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    assert(baseCommit.outcome === "ok");
    assert(firstEdition.outcome === "ok");
    const placed = {
      place: { file: debtFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "whole-symptom" },
        file: source.value,
        findings: 1,
        holding: { held: "stated" },
      },
    } as const;
    const settings = createSettings({ edition: firstEdition.value });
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
      edition: firstEdition.value,
      baseCommit: baseCommit.value,
      tracked: [source.value],
      settings: () => ({ outcome: "ok", value: reading }),
      records: () => ({ outcome: "ok", value: { ...RECORDS, records: [placed] } }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok");
    expect(run.value.report).toEqual({
      ...EMPTY_REPORT,
      stale: [{ kind: "record", record: { placed, reason: "file-generated" } }],
      unmeasured: [
        { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
      ],
    });
  });

  it("reports the vendored changes a check needs as unmeasured when git could not read the base", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const base = { state: "without-merge-base", revision: "origin/main" } as const;
    const settings = createSettings({ edition: firstEdition.value });
    const [selected] = settings.selection.selected;
    assert.isDefined(selected);
    const readsVendored = {
      ...selected,
      binding: { ...selected.binding, conventions: ["vendored"] },
    } as const;
    const stages = createStubStages({
      edition: firstEdition.value,
      baseCommit: baseCommit.value,
      settings: () => ({
        outcome: "ok",
        value: { ...settings, selection: { ...settings.selection, selected: [readsVendored] } },
      }),
      reads: () => ({ ...BASE_READS, vendoredChanges: () => ({ measured: "no", base }) }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok");
    expect(run.value.report).toEqual({
      ...EMPTY_REPORT,
      unmeasured: [{ kind: "vendored-changes-unmeasured", base }],
    });
  });

  it("lists the declared fixture and vendored folders the tree found files in, debt on one stale as file-fixture, and notes each fixtures name the tree found unmatched", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = {
      orderFixture: "src/testdata/order.ts",
      fixtureFolder: "src/testdata",
      sdk: "vendor/sdk",
      sdkClient: "vendor/sdk/client.ts",
      debtFile: "hone-records/debt/claimed-type.json",
    };
    assert(areRepoPaths(paths));
    const debt = createClaimedTypeDebt({
      debtFile: paths.debtFile,
      sourceFile: paths.orderFixture,
    });
    const settings = createSettings({
      edition: firstEdition.value,
    });
    const reading: NamedSettingsReading = {
      ...settings,
      conventions: {
        ...DEFAULT_CONVENTIONS,
        fixtures: [{ folders: ["."], names: ["testdata"] }],
        vendored: [{ folder: paths.sdk, outsideParty: "acme", version: "2.1.0" }],
      },
    };
    const stages = createStubStages({
      edition: firstEdition.value,
      baseCommit: baseCommit.value,
      settings: () => ({ outcome: "ok", value: reading }),
      records: () => ({ outcome: "ok", value: debt }),
      tree: () => ({
        outcome: "ok",
        value: {
          tree: { tracked: [], unchecked: [paths.orderFixture], declaredConfigRoots: [] },
          nestedRepositories: [],
          unmatchedExcludes: [],
          unmatchedFixtures: [{ folders: ["."], name: "samples" }],
          fixtureFiles: [paths.orderFixture],
          vendoredFiles: [paths.sdkClient],
        },
      }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok");
    expect(run.value.report).toEqual({
      ...EMPTY_REPORT,
      fixtures: [{ folder: paths.fixtureFolder, files: 1 }],
      vendored: [{ folder: paths.sdk, files: 1 }],
      "settings-notes": [{ kind: "unmatched-fixture", folders: ["."], name: "samples" }],
      stale: [{ kind: "record", record: { placed: debt.records[0], reason: "file-fixture" } }],
    });
  });

  it("judges the records at the paths git moved them to, refusing each where it is held, and counts both paths as changed", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const basket = createRepoPath("src/basket.ts");
    assert(basket.outcome === "ok");
    const held = {
      place: { file: debtFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "whole-symptom" },
        file: basket.value,
        findings: 1,
        holding: { held: "stated" },
      },
    } as const;
    const onDisk: RecordsReading = {
      ...RECORDS,
      records: [held],
      base: { measured: "yes", placements: [held] },
    };
    const stages = createStubStages({
      edition: firstEdition.value,
      records: () => ({ outcome: "ok", value: onDisk }),
      renamed: () => ({
        measured: "yes",
        renamed: new Map([[source.value, { basePath: basket.value, content: "edited" }]]),
      }),
      touched: () => ({ measured: "yes", paths: new Set([source.value]) }),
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
      moved: [{ place: held.place, file: source.value }],
      changed: new Set([source.value, basket.value]),
      forfeited: [{ place: held.place, record: { ...held.record, file: source.value } }],
      refused: [
        { place: held.place, refusals: [{ kind: "held-at-moved-path", movedTo: source.value }] },
      ],
    });
  });

  it("leaves the record of an edit inside vendored code at the path the file moved from", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = {
      debtFile: "hone-records/debt/claimed-type.json",
      folder: "vendor/acme",
      sourceFile: "vendor/acme/client.ts",
      movedTo: "vendor/acme/cl.ts",
    };
    assert(areRepoPaths(paths));
    const settings = createSettings({ edition: firstEdition.value });
    const [selected] = settings.selection.selected;
    assert(selected !== undefined);
    const binding: CheckBinding = { ...selected.binding, conventions: ["vendored"] };
    const vendoredChange: VendoredFolderChange = {
      folder: paths.folder,
      outsideParty: "acme",
      version: "2.1.0",
      since: "same-version",
      files: [paths.movedTo, paths.sourceFile],
    };
    const stages = createStubStages({
      edition: firstEdition.value,
      baseCommit: baseCommit.value,
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...settings,
          selection: { ...settings.selection, selected: [{ ...selected, binding }] },
        },
      }),
      records: () => ({ outcome: "ok", value: createCastDebtBaselined(paths) }),
      reads: () => ({
        ...BASE_READS,
        vendoredChanges: () => ({ measured: "yes", folders: [vendoredChange] }),
      }),
      renamed: () => ({
        measured: "yes",
        renamed: new Map([[paths.movedTo, { basePath: paths.sourceFile, content: "unchanged" }]]),
      }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok", "the run completes");
    const { moved, report } = run.value;

    expect({ moved, refused: report.refused }).toEqual({ moved: [], refused: [] });
  });

  it("measures the records moved by git with the files as they are", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    const firstEdition = createEdition("1");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const basket = createRepoPath("src/basket.ts");
    assert(basket.outcome === "ok");
    assert(baseCommit.outcome === "ok");
    assert(firstEdition.outcome === "ok");
    const settings = createSettings({ edition: firstEdition.value });
    const debtAtBase = {
      place: { file: debtFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "whole-symptom" },
        file: basket.value,
        findings: 1,
        holding: { held: "stated" },
      },
    } as const;
    const onDisk: RecordsReading = {
      ...RECORDS,
      records: [debtAtBase],
      base: { measured: "yes", placements: [debtAtBase] },
    };
    const stages = createStubStages({
      edition: firstEdition.value,
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: settings }),
      records: () => ({ outcome: "ok", value: onDisk }),
      renamed: () => ({
        measured: "yes",
        renamed: new Map([[source.value, { basePath: basket.value, content: "edited" }]]),
      }),
      touched: () => ({ measured: "yes", paths: new Set([source.value]) }),
      tracked: [source.value],
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    expect(stages.engines).toHaveBeenCalledExactlyOnceWith({
      settings,
      answered: [{ ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: basket.value }],
      tree: { tracked: [source.value], unchecked: [], declaredConfigRoots: [] },
      checks: STAGE_CHECKS,
      readChangedFiles: BASE_READS.changedFiles,
      readVendoredChanges: expect.any(Function),
    });
  });

  it("hands on the records it read at the paths git moved them to, so a command after it reads them no more", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const basketFile = createRepoPath("src/basket.ts");
    assert(basketFile.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const debtAtBase = {
      place: { file: debtFile.value, index: 0 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: { reaches: "whole-symptom" },
        file: basketFile.value,
        findings: 1,
        holding: { held: "stated" },
      },
    } as const;
    const stages = createStubStages({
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
        renamed: new Map([[source.value, { basePath: basketFile.value, content: "edited" }]]),
      }),
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    const run = await runVersionTwo({ stages, inputs: inputs.value, plan: CONFIGURED_PLAN });

    assert(run.outcome === "ok", "the run completes");
    expect(run.value.records).toEqual([
      { place: debtAtBase.place, record: { ...debtAtBase.record, file: source.value } },
    ]);
  });

  it("asks the settings and the records with the catalogue, and the engines with everything read", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    const firstEdition = createEdition("1");
    const source = createRepoPath("src/a.ts");
    assert(baseCommit.outcome === "ok");
    assert(firstEdition.outcome === "ok");
    assert(source.outcome === "ok");
    const arranged = { edition: firstEdition.value };
    const settings = createSettings(arranged);
    const stages = createStubStages({
      ...arranged,
      baseCommit: baseCommit.value,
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
      settings: [[{ ruleContent: TOOL_RULE_CONTENT }]],
      base: [[{ request: GIVEN_BASE.base }]],
      reads: [[{ base: { measured: "yes", commit: baseCommit.value, provenance: "in-history" } }]],
      records: [[{ content: settings.content, recordsAtBase: BASE_READS.records }]],
      renamed: [[{ renamedSinceBase: BASE_READS.renamed }]],
      engines: [
        [
          {
            settings,
            answered: [],
            tree: { tracked: [source.value], unchecked: [], declaredConfigRoots: [] },
            checks: STAGE_CHECKS,
            readChangedFiles: BASE_READS.changedFiles,
            readVendoredChanges: expect.any(Function),
          },
        ],
      ],
    });
  });

  it("fails naming the symptom a check names and no catalogue holds, and runs no engine", () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    const firstEdition = createEdition("1");
    assert(baseCommit.outcome === "ok");
    assert(firstEdition.outcome === "ok");
    const unheld: SymptomCatalogue = {
      principles: [],
      rules: [],
      cases: [],
      recipes: [],
      recordKinds: [],
      symptoms: [],
      reviewOnlyChecks: [],
      checks: [CLOCK_CHECK],
      namedBans: [],
    };
    const stages = createStubStages({
      edition: firstEdition.value,
      settings: () => ({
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
          context: "catalogue",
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
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const reads = vi.fn<VersionTwoStages["reads"]>();
    const records = vi.fn<VersionTwoStages["records"]>();
    const stages: VersionTwoStages = {
      catalogue: () => ({ outcome: "ok", value: TOOL_RULE_CONTENT }),
      settings: () => ({
        outcome: "ok",
        value: createSettings({
          edition: firstEdition.value,
        }),
      }),
      base: () => ({
        outcome: "failed",
        error: { kind: "default-branch-unreadable", remote: "origin" },
      }),
      reads,
      records,
      notInGit: () => [],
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
    const firstEdition = createEdition("1");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(firstEdition.outcome === "ok");
    assert(baseCommit.outcome === "ok");
    const stages = createStubStages({
      edition: firstEdition.value,
      baseCommit: baseCommit.value,
      base: () => ({
        outcome: "ok",
        value: {
          measured: "yes",
          commit: baseCommit.value,
          provenance: "branch-point",
          target: "refs/remotes/origin/HEAD",
        },
      }),
    });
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
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const catalogueUnread: RunLoadFailure = {
      context: "catalogue",
      failure: {
        kind: "catalogue-not-read",
        path: "/install/rules/typescript/symptoms.json",
        reason: { reason: "absent" },
      },
    };
    const stages = createStubStages({
      edition: firstEdition.value,
      catalogue: vi
        .fn<VersionTwoStages["catalogue"]>()
        .mockReturnValue({ outcome: "failed", error: catalogueUnread }),
      baseCommit: baseCommit.value,
    });

    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });

    const settingsCalls = vi.mocked(stages.settings).mock.calls;

    expect(inputs).toEqual({
      outcome: "failed",
      error: catalogueUnread,
    });
    expect(settingsCalls).toEqual([]);
  });

  it("fails with the base's refusal and reads no records when the target cannot be resolved", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const stages = createStubStages({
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
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const stages = createStubStages({
      edition: firstEdition.value,
      settings: vi.fn<VersionTwoStages["settings"]>().mockReturnValue({
        outcome: "ok",
        value: {
          ...createSettings({
            edition: firstEdition.value,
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
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const touched = vi.fn<VersionTwoStages["touched"]>().mockReturnValue({ measured: "elsewhere" });
    const stages = createStubStages({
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
        typedChecks: undefined,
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
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settingsAbsent: RunLoadFailure = {
      context: "settings",
      failure: { kind: "config-absent", repo: "/repo" },
    };
    const stages = createStubStages({
      edition: firstEdition.value,
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "failed", error: settingsAbsent }),
      baseCommit: baseCommit.value,
    });

    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });

    const enginesCalls = vi.mocked(stages.engines).mock.calls;

    expect(inputs).toEqual({
      outcome: "failed",
      error: settingsAbsent,
    });
    expect(enginesCalls).toEqual([]);
  });

  it("fails with the records' failure when the records cannot be read", () => {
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
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const webRoot = createRepoPath("packages/web");
    assert(webRoot.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");
    const untracked: RunLoadFailure = {
      context: "repository",
      failure: {
        kind: "config-root-untracked",
        root: webRoot.value,
        settingsFile: settingsFile.value,
      },
    };
    const stages = createStubStages({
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

  it("asks the base what changed in the settings' vendored folders, once for the engines and the report", async () => {
    const paths = {
      folder: "vendor/acme",
      excluded: "vendor/acme/docs",
      nested: "vendor/acme/app",
    };
    assert(areRepoPaths(paths));
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const changes = { measured: "yes", folders: [] } as const;
    const vendoredChanges = vi.fn<BaseReads["vendoredChanges"]>().mockReturnValue(changes);
    const stages = createStubStages({
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({ ...BASE_READS, vendoredChanges }),
      tree: () => ({
        outcome: "ok",
        value: {
          tree: { tracked: [], unchecked: [], declaredConfigRoots: [] },
          nestedRepositories: [paths.nested],
          unmatchedExcludes: [],
          unmatchedFixtures: [],
          fixtureFiles: [],
          vendoredFiles: [],
        },
      }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");
    const { settings } = inputs.value;
    const vendored = [{ folder: paths.folder, outsideParty: "acme", version: "1.4.0" }];

    const measured = await measureEngines({
      stages,
      inputs: {
        ...inputs.value,
        settings: {
          ...settings,
          selection: { ...settings.selection, excluded: [paths.excluded] },
          conventions: { ...settings.conventions, vendored },
        },
      },
    });
    assert(measured.outcome === "ok");
    const [engineCall] = vi.mocked(stages.engines).mock.calls;
    assert.isDefined(engineCall);
    const askedBefore = vendoredChanges.mock.calls.length;
    const readByEngine = engineCall[0].readVendoredChanges();
    const readForReport = measured.value.readVendoredChanges();

    expect({ askedBefore, readByEngine, readForReport, asked: vendoredChanges.mock.calls }).toEqual(
      {
        askedBefore: 0,
        readByEngine: changes,
        readForReport: changes,
        asked: [[{ vendored, excluded: [paths.excluded, paths.nested] }]],
      },
    );
  });

  it("fails with the engines' failure", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "tool-failed",
            detail: { kind: "unconverted", text: "ESLint could not check the file" },
          },
        ],
      },
    };
    const stages = createStubStages({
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
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = createRepoPath("src/a.ts");
    assert(source.outcome === "ok");
    const settings = createSettings({
      edition: firstEdition.value,
    });
    const stages = createStubStages({
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      tracked: [source.value],
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: settings }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");
    const noPaths = {
      unmatchedExcludes: [],
      unmatchedFixtures: [],
      nestedRepositories: [],
      fixtureFiles: [],
      vendoredFiles: [],
    };

    const measured = await measureEngines({ stages, inputs: inputs.value });

    expect(measured).toEqual({
      outcome: "ok",
      value: {
        settings,
        request: { kind: "commit", revision: "ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e" },
        base: { measured: "yes", commit: baseCommit.value, provenance: "in-history" },
        reads: BASE_READS,
        records: RECORDS,
        tree: { tracked: [source.value], unchecked: [], declaredConfigRoots: [] },
        ...noPaths,
        readVendoredChanges: expect.any(Function),
        checks: STAGE_CHECKS,
        engines: {
          checks: [
            { ...CLOCK_CHECK, heldSymptom: DATE_USED_DIRECTLY },
            { ...TEST_BODY_CHECK, heldSymptom: BRANCH_IN_A_TEST },
            { ...CAST_CHECK, heldSymptom: CLAIMED_TYPE },
          ],
          checkOnEngine: expect.any(Function),
        },
        runs: [RUN],
      },
    });
  });

  it("asks no touched set while it measures the engines", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await measureEngines({ stages, inputs: inputs.value });

    const touchedCalls = vi.mocked(stages.touched).mock.calls;

    expect(touchedCalls).toEqual([]);
  });

  it("hands the engines the run the plan leaves the typed checks to", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await measureEngines({ stages, inputs: inputs.value, plan: { typedChecks: "elsewhere" } });
    const [engineCall] = vi.mocked(stages.engines).mock.calls;

    assert(engineCall !== undefined, "the engines were run");
    expect(engineCall[0].typedChecks).toBe("elsewhere");
  });

  it("hands the engines the file each of the records answers", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const built = { a: "src/a.ts", b: "src/b.ts", debt: "hone-records/debt/claimed-type.json" };
    assert(areRepoPaths(built));
    const debt = {
      kind: "debt",
      symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      reach: { reaches: "whole-symptom" },
      findings: 1,
      holding: { held: "stated" },
    } as const;
    const records: RecordsReading = {
      ...RECORDS,
      records: [
        { place: { file: built.debt, index: 0 }, record: { ...debt, file: built.a } },
        { place: { file: built.debt, index: 1 }, record: { ...debt, file: built.b } },
      ],
    };
    const stages = createStubStages({
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
      records: vi
        .fn<VersionTwoStages["records"]>()
        .mockReturnValue({ outcome: "ok", value: records }),
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await measureEngines({ stages, inputs: inputs.value });
    const [engineCall] = vi.mocked(stages.engines).mock.calls;

    assert(engineCall !== undefined, "the engines were run");
    expect(engineCall[0].answered).toEqual([
      { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: "src/a.ts" },
      { ruleSet: TOOL_RULE_SET, symptom: "claimed-type", file: "src/b.ts" },
    ]);
  });

  it("hands the engines the base's read of the changed files, unread", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const stages = createStubStages({
      baseCommit: baseCommit.value,
      edition: firstEdition.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");

    await measureEngines({ stages, inputs: inputs.value });
    const [engineCall] = vi.mocked(stages.engines).mock.calls;

    assert(engineCall !== undefined, "the engines were run");
    expect(stages.engines).toHaveBeenCalledTimes(1);
    expect(engineCall[0].readChangedFiles).toBe(BASE_READS.changedFiles);
    expect(BASE_READS.changedFiles).not.toHaveBeenCalled();
  });

  it("fails with the engines' failure", async () => {
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const failure: RunLoadFailure = {
      context: "engines",
      failure: {
        kind: "engine-failed",
        engine: "eslint",
        failures: [
          {
            kind: "team-config-unloadable",
            detail: { kind: "parser-text", parser: "eslint", text: "eslint.config.mjs threw" },
          },
        ],
      },
    };
    const stages = createStubStages({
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
      const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
      assert(baseCommit.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const settings = createSettings({
        edition: firstEdition.value,
      });
      const [selected] = settings.selection.selected;
      assert(selected !== undefined, "the cast check is selected");
      const stages = createStubStages({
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
    const { reportCatalogue } = createReportFixtures();
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = createSettings({
      edition: firstEdition.value,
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
        },
      }),
      baseCommit: baseCommit.value,
    });
    const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
    assert(inputs.outcome === "ok", "inputs are available");
    const ruleSets = { team: { name: acmeName.value }, hone: TOOL_RULE_SET };

    const found = inputs.value.settings.content.case({
      ruleSet: ruleSets[lookIn],
      name: "keeps-state",
    });

    expect(found).toStrictEqual(expected);
  });
});

describe("readSettledCatalogue", () => {
  it("gives the settings the settings stage read, and reads no records", () => {
    const { reportCatalogue } = createReportFixtures();
    const baseCommit = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
    assert(baseCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = createSettings({ edition: firstEdition.value });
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
    };
    const stages = createStubStages({
      edition: firstEdition.value,
      settings: vi
        .fn<VersionTwoStages["settings"]>()
        .mockReturnValue({ outcome: "ok", value: settledSettings }),
      baseCommit: baseCommit.value,
    });

    const catalogue = readSettledCatalogue({ stages });

    const recordsCalls = vi.mocked(stages.records).mock.calls;

    assert(catalogue.outcome === "ok");
    expect({
      catalogue,
      symptoms: catalogue.value.content.symptoms,
      recordsCalls,
    }).toEqual({
      catalogue: { outcome: "ok", value: settledSettings },
      symptoms: [...reportCatalogue.symptoms, teamSymptom],
      recordsCalls: [],
    });
  });
});

it("compares a change to hone.config.json under the head settings, refusing only a selection of no checks", async () => {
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
              catalogue: createReportFixtures().reportCatalogue,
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

  const run = await runVersionTwo({ stages, inputs: inputs.value, plan: PLAN_COMPARING_COUNTS });

  assert(run.outcome === "ok");
  expect(run.value.report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: {
      revision: landingRevisionCommit.value,
      issues: [{ kind: "no-checks" }],
    },
  });
});

it("compares a selected check from a team rule set like one shipped with Hone", async () => {
  const base = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
  const landingRevisionCommit = createCommit("5e1f005e1f005e1f005e1f005e1f005e1f005e1f");
  const firstEdition = createEdition("1");
  const acmeName = createRuleSetName("acme");
  const source = createRepoPath("src/a.ts");
  assert(base.outcome === "ok");
  assert(source.outcome === "ok");
  assert(landingRevisionCommit.outcome === "ok");
  assert(firstEdition.outcome === "ok");
  assert(acmeName.outcome === "ok");
  const reading = createSettings({ edition: firstEdition.value });
  const [cast] = reading.selection.selected;
  assert(cast !== undefined, "the cast check is selected");
  const ruleSet = { name: acmeName.value };
  const team = {
    ...cast,
    address: { ruleSet, check: HIT.check },
    binding: { ...cast.binding, ruleSet, checkOptions: { kind: "piece" } },
  } as const;
  const hit: BoundCheckHit = { ...HIT, file: source.value };
  const stages = createStubStages({
    baseCommit: base.value,
    edition: firstEdition.value,
    settings: () => ({
      outcome: "ok",
      value: { ...reading, selection: { ...reading.selection, selected: [team] } },
    }),
    engines: () => Promise.resolve({ outcome: "ok", value: [{ ...RUN, measured: [hit] }] }),
    touched: () => ({
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingRevisionCommit.value,
    }),
  });
  const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
  assert(inputs.outcome === "ok", "inputs are available");

  const run = await runVersionTwo({ stages, inputs: inputs.value, plan: PLAN_COMPARING_COUNTS });

  assert(run.outcome === "ok");
  expect(run.value.report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: { revision: landingRevisionCommit.value, issues: [] },
  });
});

it("reads the landing directives of each debt pair on a touched file under no-new-findings, and leaves the pair they make file-wide out of the totals", async () => {
  const base = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
  assert(base.outcome === "ok");
  const landingRevisionCommit = createCommit("5e1f005e1f005e1f005e1f005e1f005e1f005e1f");
  assert(landingRevisionCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const source = createRepoPath("src/a.ts");
  assert(source.outcome === "ok");
  const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
  assert(debtFile.outcome === "ok");
  const landing = vi
    .fn<BaseReads["landing"]>()
    .mockResolvedValue([
      { check: HIT.check, file: source.value, ruleSet: HIT.ruleSet, landing: "file-wide" },
    ]);
  const stages = createStubStages({
    baseCommit: base.value,
    edition: firstEdition.value,
    reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({ ...BASE_READS, landing }),
    records: vi.fn<VersionTwoStages["records"]>().mockReturnValue({
      outcome: "ok",
      value: createCastDebtBaselined({ debtFile: debtFile.value, sourceFile: source.value }),
    }),
    touched: vi.fn<VersionTwoStages["touched"]>().mockReturnValue({
      measured: "pinned-ancestor",
      paths: new Set([source.value]),
      landingRevision: landingRevisionCommit.value,
    }),
  });
  const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
  assert(inputs.outcome === "ok", "inputs are available");

  const run = await runVersionTwo({ stages, inputs: inputs.value, plan: PLAN_COMPARING_COUNTS });
  assert(run.outcome === "ok", "the run completes");
  assert(run.value.report.judged === "counted-debt", "the run compares counts");

  expect({ asked: landing.mock.calls, totals: run.value.report.checkTotals }).toEqual({
    asked: [
      [
        {
          pairs: [
            {
              check: HIT.check,
              file: source.value,
              landingFile: source.value,
              ruleSet: HIT.ruleSet,
            },
          ],
          bindings: [{ ...CAST_BINDING, edition: firstEdition.value }],
          checks: STAGE_CHECKS,
        },
      ],
    ],
    totals: [],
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
  const base = createCommit("ba5eba5eba5eba5eba5eba5eba5eba5eba5eba5e");
  assert(base.outcome === "ok");
  const landingRevisionCommit = createCommit("5e1f005e1f005e1f005e1f005e1f005e1f005e1f");
  assert(landingRevisionCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const source = createRepoPath("src/a.ts");
  assert(source.outcome === "ok");
  const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
  assert(debtFile.outcome === "ok");
  const landing = vi.fn<BaseReads["landing"]>().mockResolvedValue([]);
  const stages = createStubStages({
    baseCommit: base.value,
    edition: firstEdition.value,
    reads: vi.fn<VersionTwoStages["reads"]>().mockReturnValue({ ...BASE_READS, landing }),
    records: () => ({
      outcome: "ok",
      value: createCastDebtBaselined({ debtFile: debtFile.value, sourceFile: source.value }),
    }),
    touched: () => touched({ source: source.value, landingRevision: landingRevisionCommit.value }),
  });
  const inputs = createVersionTwoInputs({ stages, requested: GIVEN_BASE });
  assert(inputs.outcome === "ok", "inputs are available");

  const run = await runVersionTwo({ stages, inputs: inputs.value, plan });

  expect({ outcome: run.outcome, asked: landing.mock.calls }).toEqual({ outcome: "ok", asked: [] });
});

import { assert, describe, expect, it, vi } from "vitest";

import type { CheckFinding } from "../../domain/finding/governance.ts";
import { createCheckEngines, createRuleContent } from "../../domain/language-layer/rule-content.ts";
import {
  type AuthorisedLocationKind,
  type Case,
  type Check,
  type Engine,
  type Principle,
  type Recipe,
  type Rule,
  type Symptom,
  type SymptomCatalogue,
  type UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import {
  answerCountedFindings,
  createCountedChecksAnswerer,
  answerFindings,
  type FindingAssessment,
  type LackingBinding,
  type UnreportedBinding,
} from "../../domain/records/answering/answering.ts";
import type { CountedChecks } from "../../domain/records/answering/counted-checks.ts";
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type {
  Debt,
  PlacedRecord,
  RecordNote,
  RecordsReading,
  RefusedRecord,
  SymptomReach,
  StatedDebt,
} from "../../domain/records/hone-records/hone-record.ts";
import { runVerdictOf } from "../../domain/report/report-sections.ts";
import type { CheckForfeiture, RunReport } from "../../domain/report/run-report.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../domain/repository/repo-paths.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import { createTeamRuleSet, TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import type { TeamRuleSet } from "../../domain/rule-set/rule-set-identity-types.ts";
import type { BoundCheckHit, BoundCheckException } from "../../domain/runner/check-observations.ts";
import type { ChecksSliceProblem, MisnamedRuleId } from "../../domain/runner/checks-run-report.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import type { NamedEngineProjection, NamedEngineRun } from "../ports/engine/engine-run.ts";
import {
  type RunReportRequest,
  createNamedRunReport,
  mapSettingsToReportSettings,
} from "./run-report-of.ts";
import type { NamedSettingsReading } from "./settings/read-settings.ts";

const WHOLE_SYMPTOM: SymptomReach = { reaches: "whole-symptom" };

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

const CLAIMED_TYPE_ADDRESS = { ruleSet: TOOL_RULE_SET, name: "claimed-type" };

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

const CAST_HIT = {
  ruleSet: "hone",
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
  check: "claimed-type#cast-expressions",
} satisfies Omit<BoundCheckHit, "file">;

const createCastHit = (request: { readonly file: RepoPath }): BoundCheckHit => ({
  ...CAST_HIT,
  file: request.file,
});

const createCastFinding = (request: { readonly file: RepoPath }) => ({
  ...createCastHit(request),
  engine: ESLINT,
  ruleSet: TOOL_RULE_SET,
});

const createProjections = (request: { readonly projectionFile: RepoPath }) =>
  ({
    none: { projection: "none" },
    current: { projection: "current-with-file", projectionFile: request.projectionFile },
    "out-of-date": { projection: "out-of-date", projectionFile: request.projectionFile },
    missing: { projection: "missing", projectionFile: request.projectionFile },
    "not-included": {
      projection: "not-included",
      projectionFile: request.projectionFile,
      cause: { kind: "eslint-file-outside-projection" },
    },
  }) satisfies Record<
    "none" | "current" | "out-of-date" | "missing" | "not-included",
    NamedEngineProjection
  >;

const createEngineRun = (request: {
  readonly hits: readonly BoundCheckHit[];
  readonly projection: "none" | "current" | "out-of-date" | "missing" | "not-included";
  readonly fileA: RepoPath;
  readonly projectionFile: RepoPath;
}): NamedEngineRun => ({
  engine: ESLINT,
  hits: request.hits,
  nativeExceptions: [],
  coverableKinds: ["config-override", "inline-disable"],
  ...createProjections({ projectionFile: request.projectionFile })[request.projection],
  coverage: { kind: "scoped", candidateFiles: [request.fileA], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: request.hits,
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const createTeamCastSelected = (request: {
  readonly castSelection: RunReportRequest["selection"]["selected"][number];
  readonly acme: TeamRuleSet;
}) => {
  const teamCastCheck: Check = {
    ...CAST_CHECK,
    symptom: { ruleSet: request.acme, name: "claimed-type" },
  };
  const teamSelected: RunReportRequest["selection"]["selected"][number] = {
    ...request.castSelection,
    address: { ruleSet: request.acme, check: "claimed-type#cast-expressions" },
    binding: {
      ...request.castSelection.binding,
      ruleSet: request.acme,
      engine: ESLINT,
      checkOptions: { kind: "piece" },
    },
  };
  return { teamCastCheck, teamSelected };
};

const createDebtRecord = (request: {
  readonly file: Debt["file"];
  readonly recordFile: RepoPath;
  readonly index: number;
}): PlacedRecord => ({
  place: { file: request.recordFile, index: request.index },
  record: {
    kind: "debt",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    reach: WHOLE_SYMPTOM,
    file: request.file,
    findings: 1,
    holding: { held: "stated" },
  },
});

const createCastSelection = (request: { readonly edition: Edition }) =>
  ({
    address: { ruleSet: TOOL_RULE_SET, check: "claimed-type#cast-expressions" },
    exceptions: "allowed",
    binding: {
      address: "claimed-type#cast-expressions",
      ruleSet: TOOL_RULE_SET,
      engine: "eslint",
      checkOptions: { kind: "piece" },
      anchor: { kind: "file" },
      pieceRoot: "/install/pieces",
      settings: {},
      settingValues: {},
      edition: request.edition,
    },
    editions: {
      declared: [request.edition],
      default: request.edition,
      latest: request.edition,
    },
  }) satisfies RunReportRequest["selection"]["selected"][number];

const createSelectsCast = (request: {
  readonly edition: Edition;
}): RunReportRequest["selection"] => ({
  selected: [createCastSelection(request)],
  notAdopted: [],
  notRun: [],
  excluded: [],
  eslintConfigRoots: [],
});

const createTouchedDebtAnswer =
  (request: {
    readonly findings: readonly CheckFinding[];
    readonly lacking: readonly LackingBinding[];
    readonly unreported: readonly UnreportedBinding[];
  }): FindingAssessment =>
  () => ({
    judged: "touched-debt",
    unmeasured: [],
    findings: request.findings,
    answered: [],
    held: [],
    stale: [],
    lacking: request.lacking,
    unreported: request.unreported,
    unjudged: [],
    forfeited: [],
    paid: [],
    unrecorded: [],
    debtCounts: [],
    debtFindingCounts: createFindingCounts({ findings: [] }),
  });

const createCarriedLocation = (request: {
  readonly file: Debt["file"];
  readonly recordFile: RepoPath;
  readonly index: number;
}): PlacedRecord => ({
  place: { file: request.recordFile, index: request.index },
  record: {
    kind: "authorised-location",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    reach: { reaches: "one-check", check: CAST_CHECK },
    file: request.file,
    holding: {
      binding: {},
      held: "carried",
      lacks: [],
      standing: { judgement: "unjudged", cause: "base-not-measured" },
    },
  },
});

const NO_RECORDS: RecordsReading = {
  records: [],
  refused: [],
  notes: [],
  base: { measured: "yes", placements: [] },
};

const MEASURED_NOTHING_TOUCHED: TouchedSet = { measured: "yes", paths: new Set() };

const createReportCatalogue = () => {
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

const createReportFixtures = () => {
  const catalogue = createReportCatalogue();

  const runRequest: RunReportRequest = {
    answer: answerFindings,
    available: [],
    selection: { selected: [], notAdopted: [], notRun: [], excluded: [], eslintConfigRoots: [] },
    excluded: [],
    fixtures: [],
    vendored: [],
    fixtureFiles: [],
    vendoredFiles: [],
    readVendoredChanges: vi.fn<RunReportRequest["readVendoredChanges"]>(),
    notInGit: [],
    generated: [],
    notes: [],
    records: NO_RECORDS,
    touched: MEASURED_NOTHING_TOUCHED,
    changed: new Set(),
    renamed: new Map(),
    runs: [],
    landing: [],
    tracked: [],
    nestedRepositories: [],
    typedChecks: undefined,
    unmatchedExcludes: [],
    unmatchedFixtures: [],
    content: createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: catalogue.reportCatalogue }],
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

  return { ...catalogue, runRequest };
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

const REPORTED_FILES = {
  fileA: "src/a.ts",
  fileB: "src/b.ts",
  projectionFile: "hone.eslint.mjs",
  debtFile: "hone-records/debt/claimed-type.json",
};

describe("createNamedRunReport, findings and records", () => {
  it.each([
    { projection: "current", problems: [] },
    {
      projection: "out-of-date",
      problems: [
        {
          scope: "projection",
          engine: { name: "eslint" },
          state: "out-of-date",
          file: "hone.eslint.mjs",
        },
      ],
    },
  ] as const)(
    "reports measured-nothing when the $projection projection measured nothing",
    ({ projection, problems }) => {
      const fileA = createRepoPath("src/a.ts");
      assert(fileA.outcome === "ok");
      const fileB = createRepoPath("src/b.ts");
      assert(fileB.outcome === "ok");
      const projectionFile = createRepoPath("hone.eslint.mjs");
      assert(projectionFile.outcome === "ok");
      const { runRequest } = createReportFixtures();

      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");

      const report = createNamedRunReport({
        ...runRequest,
        selection: createSelectsCast({ edition: firstEdition.value }),
        tracked: [fileA.value, fileB.value],
        runs: [
          createEngineRun({
            hits: [],
            projection,
            fileA: fileA.value,
            projectionFile: projectionFile.value,
          }),
        ],
      });

      expect(report).toEqual({
        ...EMPTY_REPORT,
        unmeasured: [
          {
            kind: "engine-not-run",
            engine: { name: ESLINT },
            projection: "measured-nothing",
          },
        ],
        "projection-problems": problems,
        assessment: [],
      });
    },
  );

  it("reports a finding no record answers, naming its engine, with the note of its symptom", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const castHit = createCastHit({ file: fileA.value });
    const castFinding = createCastFinding({ file: fileA.value });
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      selection: selectsCast,
      runs: [
        createEngineRun({
          hits: [castHit],
          projection: "current",
          fileA: fileA.value,
          projectionFile: projectionFile.value,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      symptoms: [CLAIMED_TYPE_ADDRESS],
    });
  });

  it("lists a symptom once when findings of its check fall in several files", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const castHit = createCastHit({ file: fileA.value });
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const secondHit: BoundCheckHit = { ...castHit, file: fileB.value };
    const findings = [
      createCastFinding({ file: fileA.value }),
      createCastFinding({ file: fileB.value }),
    ];

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      selection: selectsCast,
      runs: [
        createEngineRun({
          hits: [castHit, secondHit],
          projection: "current",
          fileA: fileA.value,
          projectionFile: projectionFile.value,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings,
      debtFindingCounts: createFindingCounts({ findings }),
      symptoms: [CLAIMED_TYPE_ADDRESS],
    });
  });

  it("lists Hone's symptom and a team's same-named symptom apart when both checks find", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const castHit = createCastHit({ file: fileA.value });
    const fixtures = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const castSelection = createCastSelection({ edition: firstEdition.value });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const { teamCastCheck, teamSelected } = createTeamCastSelected({
      castSelection,
      acme,
    });
    const teamHit: BoundCheckHit = { ...castHit, ruleSet: acme, file: fileB.value };
    const findings = [
      createCastFinding({ file: fileA.value }),
      { ...createCastFinding({ file: fileB.value }), ruleSet: acme },
    ];
    const catalogue = {
      ...fixtures.reportCatalogue,
      symptoms: [CLAIMED_TYPE, teamClaimedType],
      checks: [CAST_CHECK, teamCastCheck],
    };

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      tracked: [fileA.value, fileB.value],
      selection: { ...fixtures.runRequest.selection, selected: [castSelection, teamSelected] },
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
      engines: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...CAST_CHECK, heldSymptom: CLAIMED_TYPE },
              { ...teamCastCheck, heldSymptom: teamClaimedType },
            ],
          },
        ],
      }),
      runs: [
        createEngineRun({
          hits: [castHit, teamHit],
          projection: "current",
          fileA: fileA.value,
          projectionFile: projectionFile.value,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings,
      debtFindingCounts: createFindingCounts({ findings }),
      symptoms: [CLAIMED_TYPE_ADDRESS, { ruleSet: acme, name: "claimed-type" }],
    });
  });

  it("keeps the selected team owner when Hone declares the same local check", () => {
    const repoPaths = { fileA: "src/a.ts", fileB: "src/b.ts", projectionFile: "hone.eslint.mjs" };
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile } = repoPaths;
    const castFinding = createCastFinding({ file: fileA });
    const fixtures = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const castSelection = createCastSelection({ edition: firstEdition.value });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const { teamCastCheck, teamSelected } = createTeamCastSelected({
      castSelection,
      acme,
    });
    const teamHit: BoundCheckHit = { ...createCastHit({ file: fileA }), ruleSet: acme };
    const teamFinding = { ...castFinding, ruleSet: acme };
    const selection: RunReportRequest["selection"] = {
      ...fixtures.runRequest.selection,
      selected: [teamSelected],
    };
    const catalogue = {
      ...fixtures.reportCatalogue,
      symptoms: [CLAIMED_TYPE, teamClaimedType],
      checks: [CAST_CHECK, teamCastCheck],
    };

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      tracked: [fileA, fileB],
      selection,
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
      engines: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...CAST_CHECK, heldSymptom: CLAIMED_TYPE },
              { ...teamCastCheck, heldSymptom: teamClaimedType },
            ],
          },
        ],
      }),
      runs: [
        createEngineRun({
          hits: [teamHit],
          projection: "current",
          fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [teamFinding],
      debtFindingCounts: createFindingCounts({ findings: [teamFinding] }),
      symptoms: [{ ruleSet: acme, name: "claimed-type" }],
    });
  });

  it("counts measured findings for both owners of the same local check", () => {
    const repoPaths = { fileA: "src/a.ts", projectionFile: "hone.eslint.mjs" };
    assert(areRepoPaths(repoPaths));
    const { fileA } = repoPaths;
    const castHit = createCastHit({ file: fileA });
    const fixtures = createReportFixtures();
    const pin = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    const acme = createTeamRuleSet({ name: "acme" });
    assert(pin.outcome === "ok");
    assert(acme !== undefined);
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const cast = createCastSelection({ edition: edition.value });
    const teamCheck = {
      ...CAST_CHECK,
      symptom: { ...CAST_CHECK.symptom, ruleSet: acme },
      heldSymptom: { ...CLAIMED_TYPE, ruleSet: acme },
      engines: [WALKER],
    };
    const selected: RunReportRequest["selection"]["selected"][number] = {
      ...cast,
      address: { ruleSet: acme, check: CAST_HIT.check },
      binding: { ...cast.binding, ruleSet: acme, engine: "walker" },
    };
    const teamHit = { ...castHit, ruleSet: acme };
    const engines = createCheckEngines({
      catalogues: [{ checks: [{ ...CAST_CHECK, heldSymptom: CLAIMED_TYPE }, teamCheck] }],
    });
    const increased = { kind: "increased", ceiling: 0, observed: 1, files: [fileA] } as const;

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      answer: answerCountedFindings,
      ...engines,
      selection: { ...fixtures.runRequest.selection, selected: [cast, selected] },
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([fileA]),
        landingRevision: pin.value,
      },
      changed: new Set([fileA]),
      runs: [
        createEngineRun({ ...repoPaths, hits: [castHit], projection: "current" }),
        {
          ...createEngineRun({ ...repoPaths, hits: [teamHit], projection: "none" }),
          engine: "walker",
        },
      ],
    });

    assert(report.judged === "counted-debt");
    expect(report.debtComparison).toEqual({
      revision: pin.value,
      issues: [
        { ...increased, check: "acme/claimed-type#cast-expressions" },
        { ...increased, check: "claimed-type#cast-expressions" },
      ],
    });
  });

  it("reports a Walker finding with the named check’s catalogue symptom", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const fixtures = createReportFixtures();
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const clockHit: BoundCheckHit = {
      ruleSet: "hone",
      check: "date-used-directly#clock-sources",
      file: fileA.value,
      anchor: { line: 2, column: 0 },
      snippet: "startedAt",
    };

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      tracked: [fileA.value, fileB.value],
      selection: {
        ...fixtures.runRequest.selection,
        selected: [
          {
            address: { ruleSet: TOOL_RULE_SET, check: "date-used-directly#clock-sources" },
            exceptions: "allowed",
            binding: {
              address: "date-used-directly#clock-sources",
              ruleSet: TOOL_RULE_SET,
              engine: "walker",
              anchor: { kind: "file" },
              pieceRoot: "/install/pieces",
              settings: {},
              settingValues: {},
              edition: edition.value,
            },
            editions: { declared: [edition.value], default: edition.value, latest: edition.value },
          },
        ],
      },
      runs: [
        {
          ...createEngineRun({
            hits: [clockHit],
            projection: "current",
            fileA: fileA.value,
            projectionFile: projectionFile.value,
          }),
          engine: "walker",
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [{ ...clockHit, engine: "walker", ruleSet: TOOL_RULE_SET }],
      debtFindingCounts: createFindingCounts({ findings: [clockHit] }),
      symptoms: [{ ruleSet: TOOL_RULE_SET, name: "date-used-directly" }],
    });
  });

  it("reports a finding a record answers as answered, the record as not stale, and the findings the debt answers as its count", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        createEngineRun({
          hits: [castHit],
          projection: "current",
          fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      answered: [{ finding: castFinding, by: [debt] }],
      debtCounts: [
        {
          place: debt.place,
          debt: debt.record,
          answered: 1,
          checks: [{ check: "claimed-type#cast-expressions", answered: 1 }],
        },
      ],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
    });
  });

  it("reports an inline disable a record holds as held by that record, and the record as not stale but unjudged for its base", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const location = createCarriedLocation({
      file: fileA.value,
      index: 0,
      recordFile: locationFile.value,
    });
    const disable: BoundCheckException = {
      ruleSet: "hone",
      kind: "inline-disable",
      check: "claimed-type#cast-expressions",
      file: fileA.value,
      line: 3,
      text: "// eslint-disable-next-line",
      reach: "one-check",
      extent: "lines",
    };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      records: { ...NO_RECORDS, records: [location] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA: fileA.value,
            projectionFile: projectionFile.value,
          }),
          nativeExceptions: [disable],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      held: [{ exception: { ...disable, engine: ESLINT }, by: [location] }],
      debtFindingCounts: createFindingCounts({ findings: [disable] }),
      unjudged: [{ placed: location, cause: "base-not-measured" }],
      carried: [
        {
          place: location.place,
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      ],
    });
  });

  it("reports each exclude entry that matches no tracked file as stale, after the stale records", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");
    const coverageFolder = createRepoPath("coverage");
    assert(coverageFolder.outcome === "ok");
    const castHit = createCastHit({ file: fileA.value });
    const castFinding = createCastFinding({ file: fileA.value });
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileB.value, index: 0, recordFile: debtFile.value });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      unmatchedExcludes: [distFolder.value, coverageFolder.value],
      unmatchedFixtures: [],
      runs: [
        {
          ...createEngineRun({
            hits: [castHit],
            projection: "current",
            fileA: fileA.value,
            projectionFile: projectionFile.value,
          }),
          measured: [
            { check: CAST_HIT.check, file: fileA.value, ruleSet: TOOL_RULE_SET },
            { check: CAST_HIT.check, file: fileB.value, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      stale: [
        { kind: "record", record: { placed: debt, reason: "credited-nothing" } },
        { kind: "exclude", exclude: distFolder.value },
        { kind: "exclude", exclude: coverageFolder.value },
      ],
      symptoms: [CLAIMED_TYPE_ADDRESS],
    });
  });

  it("reports each authorised location whose binding lacks a specific its findings report as stale, after the exclude entries", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationFile.outcome === "ok");
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");
    const castHit = createCastHit({ file: fileA.value });
    const castFinding = createCastFinding({ file: fileA.value });
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const location = createCarriedLocation({
      file: fileA.value,
      index: 0,
      recordFile: locationFile.value,
    });
    const answer = createTouchedDebtAnswer({
      findings: [castFinding],
      lacking: [{ placed: location, lacking: ["target-type"] }],
      unreported: [],
    });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      answer,
      selection: selectsCast,
      unmatchedExcludes: [distFolder.value],
      unmatchedFixtures: [],
      runs: [
        createEngineRun({
          hits: [castHit],
          projection: "current",
          fileA: fileA.value,
          projectionFile: projectionFile.value,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      symptoms: [CLAIMED_TYPE_ADDRESS],
      stale: [
        { kind: "exclude", exclude: distFolder.value },
        { kind: "lacking-binding", lacking: { placed: location, lacking: ["target-type"] } },
      ],
    });
  });

  it("reports each authorised location binding a specific its check's edition does not report as stale, naming the edition its binding reports it from", () => {
    const repoPaths = {
      fileA: "src/a.ts",
      projectionFile: "hone.eslint.mjs",
      locationFile: "hone-records/authorised-locations/claimed-type.json",
    };
    assert(areRepoPaths(repoPaths));
    const { locationFile, ...engineFiles } = repoPaths;
    const { fileA } = engineFiles;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const castSelection = createCastSelection({ edition: firstEdition.value });
    const castBinding = {
      ...castSelection.binding,
      findingSpecificsFrom: { "target-type": secondEdition.value },
    };
    const selectsCast = {
      ...createSelectsCast({ edition: firstEdition.value }),
      selected: [{ ...castSelection, binding: castBinding }],
    };
    const location = createCarriedLocation({ file: fileA, index: 0, recordFile: locationFile });
    const castHit = createCastHit({ file: fileA });
    const unreported = { specific: "target-type", check: "claimed-type#cast-expressions" } as const;
    const castFinding = createCastFinding({ file: fileA });
    const answer = createTouchedDebtAnswer({
      findings: [castFinding],
      lacking: [],
      unreported: [{ placed: location, unreported: [unreported] }],
    });

    const report = createNamedRunReport({
      ...runRequest,
      answer,
      selection: selectsCast,
      runs: [createEngineRun({ ...engineFiles, hits: [castHit], projection: "current" })],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      symptoms: [CLAIMED_TYPE_ADDRESS],
      stale: [
        {
          kind: "unreported-binding",
          unreported: {
            placed: location,
            unreported: [
              { specific: "target-type", check: "claimed-type#cast-expressions", from: "2" },
            ],
          },
        },
      ],
    });
  });

  it("reports a record that answers nothing as stale", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileB, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [castHit],
            projection: "current",
            fileA,
            projectionFile,
          }),
          measured: [
            { check: CAST_HIT.check, file: fileA, ruleSet: TOOL_RULE_SET },
            { check: CAST_HIT.check, file: fileB, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      stale: [{ kind: "record", record: { placed: debt, reason: "credited-nothing" } }],
      symptoms: [CLAIMED_TYPE_ADDRESS],
    });
  });

  it("calls a record unjudged for its file, not stale, when the engine measuring its check was not in effect, since nothing was measured", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        createEngineRun({
          hits: [],
          projection: "not-included",
          fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unjudged: [{ placed: debt, cause: "file-not-measured" }],
      unmeasured: [
        {
          kind: "engine-not-run",
          engine: ESLINT_ENGINE,
          projection: "not-included",
          file: projectionFile,
          cause: { kind: "eslint-file-outside-projection" },
        },
      ],
    });
  });

  it("calls a record unjudged for its file, not stale, when a package slice is missing and the engine measured no file under a current root projection, and says the engine measured nothing", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const packageProjection = createRepoPath("packages/a/hone.eslint.mjs");
    assert(packageProjection.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileA.value, index: 0, recordFile: debtFile.value });
    const missingSlice: ChecksSliceProblem = {
      file: packageProjection.value,
      state: "missing",
    };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA: fileA.value,
            projectionFile: projectionFile.value,
          }),
          slices: [missingSlice],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unjudged: [{ placed: debt, cause: "file-not-measured" }],
      unmeasured: [
        { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
      ],
      "projection-problems": [
        { scope: "slice", engine: ESLINT_ENGINE, state: "missing", file: missingSlice.file },
      ],
    });
  });

  it("calls a record unjudged for its file, not stale, when the projection is out of date and the engine linted nothing, and says the engine measured nothing beside the out-of-date problem", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        createEngineRun({
          hits: [],
          projection: "out-of-date",
          fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unjudged: [{ placed: debt, cause: "file-not-measured" }],
      unmeasured: [
        { kind: "engine-not-run", engine: ESLINT_ENGINE, projection: "measured-nothing" },
      ],
      "projection-problems": [
        {
          scope: "projection",
          engine: ESLINT_ENGINE,
          state: "out-of-date",
          file: projectionFile,
        },
      ],
    });
  });

  it("calls a record stale once the engine measured its check at its file and nothing credited it", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileB, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA,
            projectionFile,
          }),
          measured: [
            { check: "claimed-type#cast-expressions", file: fileB, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [{ kind: "record", record: { placed: debt, reason: "credited-nothing" } }],
    });
  });

  it("calls a record stale when its file is no longer in the tree, since no run can measure a file that is gone", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      tracked: [fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA,
            projectionFile,
          }),
          measured: [
            { check: "claimed-type#cast-expressions", file: fileB, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [{ kind: "record", record: { placed: debt, reason: "file-gone" } }],
    });
  });

  it("calls a record stale when the settings exclude its file, which is still in the repository but out of what is checked", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      excluded: [fileA],
      tracked: [fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA,
            projectionFile,
          }),
          measured: [
            { check: "claimed-type#cast-expressions", file: fileB, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      excluded: [fileA],
      stale: [{ kind: "record", record: { placed: debt, reason: "file-excluded" } }],
    });
  });

  it("lists the fixture folders with their file counts and calls a record on one stale, as a fixture folder holds test data no check judges", () => {
    const orderFixture = createRepoPath("src/fixtures/order.ts");
    assert(orderFixture.outcome === "ok");
    const refundFixture = createRepoPath("src/fixtures/refund.ts");
    assert(refundFixture.outcome === "ok");
    const fixtureFolder = createRepoPath("src/fixtures");
    assert(fixtureFolder.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({
      file: orderFixture.value,
      index: 0,
      recordFile: debtFile.value,
    });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      fixtures: [{ folders: ["."], names: ["fixtures"] }],
      vendored: [],
      fixtureFiles: [orderFixture.value, refundFixture.value],
      vendoredFiles: [],
      notInGit: [{ kind: "file", path: fileB.value }],
      tracked: [fileB.value],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA: orderFixture.value,
            projectionFile: projectionFile.value,
          }),
          measured: [
            { check: "claimed-type#cast-expressions", file: fileB.value, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      fixtures: [{ folder: fixtureFolder.value, files: 2 }],
      vendored: [],
      "not-in-git": [{ kind: "file", path: fileB.value }],
      stale: [{ kind: "record", record: { placed: debt, reason: "file-fixture" } }],
    });
  });

  it("lists each vendored folder with the count of its files", () => {
    const paths = { sdk: "vendor/sdk", client: "vendor/sdk/client.ts" };
    assert(areRepoPaths(paths));
    const { runRequest } = createReportFixtures();

    const report = createNamedRunReport({
      ...runRequest,
      vendored: [{ folder: paths.sdk, outsideParty: "acme", version: "2.1.0" }],
      vendoredFiles: [paths.client],
    });

    expect(report).toEqual({ ...EMPTY_REPORT, vendored: [{ folder: "vendor/sdk", files: 1 }] });
  });

  it("calls a record stale when generated holds its file and its check reads generated", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const cast = createCastSelection({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      selection: {
        ...createSelectsCast({ edition: firstEdition.value }),
        selected: [{ ...cast, binding: { ...cast.binding, conventions: ["generated"] } }],
      },
      generated: [{ files: [fileA], outsideParty: "openapi" }],
      tracked: [fileA, fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA,
            projectionFile,
          }),
          measured: [
            { check: "claimed-type#cast-expressions", file: fileB, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [{ kind: "record", record: { placed: debt, reason: "file-generated" } }],
    });
  });

  it("names a folder with its own hone.config.json and calls a record on a file there stale, for that folder's own check to judge", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const nested = createRepoPath("packages/web");
    assert(nested.outcome === "ok");
    const nestedFile = createRepoPath("packages/web/a.ts");
    assert(nestedFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: nestedFile.value, index: 0, recordFile: debtFile.value });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      nestedRepositories: [nested.value],
      tracked: [fileB.value],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA: fileA.value,
            projectionFile: projectionFile.value,
          }),
          measured: [
            { check: "claimed-type#cast-expressions", file: fileB.value, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      "nested-repositories": [nested.value],
      stale: [{ kind: "record", record: { placed: debt, reason: "file-in-nested-repository" } }],
    });
  });

  it("calls a record unjudged for its file, not stale, when the engine measured other files but not its file", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileB, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA,
            projectionFile,
          }),
          measured: [
            { check: "claimed-type#cast-expressions", file: fileA, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unjudged: [{ placed: debt, cause: "file-not-measured" }],
    });
  });

  it("reports debt on a file the change touched as forfeited, and the finding it held as unanswered", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      touched: { measured: "yes", paths: new Set([fileA]) },
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        createEngineRun({
          hits: [castHit],
          projection: "current",
          fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      forfeited: [debt],
      symptoms: [CLAIMED_TYPE_ADDRESS],
    });
  });

  it("notes debt with no count beside the finding it answers", () => {
    const repoPaths = REPORTED_FILES;
    assert(areRepoPaths(repoPaths));
    const { fileA, fileB, projectionFile, debtFile } = repoPaths;
    const castHit = createCastHit({ file: fileA });
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value });
    const uncounted: StatedDebt = {
      kind: "debt",
      symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      reach: WHOLE_SYMPTOM,
      file: fileA,
      holding: { held: "stated" },
    };
    const place = { file: debtFile, index: 0 };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [{ place, record: uncounted }] },
      runs: [createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile })],
    });

    expect(report["record-notes"]).toEqual([
      { place, note: { kind: "count-missing", debt: uncounted } },
    ]);
  });

  it("carries what the records reading found: refused records, catalogue notes and the records carried from version 1", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const carried: PlacedRecord = {
      place: { file: debtFile.value, index: 3 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: WHOLE_SYMPTOM,
        file: fileB.value,
        holding: { held: "carried", lacks: [], standing: { judgement: "established" } },
      },
    };
    const catalogueNote: RecordNote = {
      place: { file: debtFile.value, index: 2 },
      note: { kind: "unknown-case", case: "parses a webhook", owes: "declared-not-asserted" },
    };
    const refused: RefusedRecord = {
      place: { file: debtFile.value, index: 1 },
      refusals: [{ kind: "carried-changed-since-base" }],
    };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      records: {
        records: [carried],
        refused: [refused],
        notes: [catalogueNote],
        base: { measured: "yes", placements: [] },
      },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      refused: [refused],
      unjudged: [{ placed: carried, cause: "check-not-run" }],
      "record-notes": [catalogueNote],
      carried: [
        {
          place: { file: debtFile.value, index: 3 },
          lacks: [],
          standing: { judgement: "established" },
        },
      ],
    });
  });
});

describe("createNamedRunReport, what the run could not measure", () => {
  it("lists unmeasured forfeiture before unmeasured carryover and a missing engine projection", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const debt = createDebtRecord({ file: fileB.value, index: 0, recordFile: debtFile.value });
    const location = createCarriedLocation({
      file: fileA.value,
      index: 1,
      recordFile: locationFile.value,
    });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      touched: { measured: "no", base: { state: "not-given" } },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: { state: "not-given" } },
        records: [debt, location],
      },
      runs: [
        createEngineRun({
          hits: [],
          projection: "missing",
          fileA: fileA.value,
          projectionFile: projectionFile.value,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unmeasured: [
        { kind: "forfeiture-unmeasured", base: { state: "not-given" } },
        { kind: "import-unmeasured", base: { state: "not-given" } },
        {
          kind: "engine-not-run",
          engine: ESLINT_ENGINE,
          projection: "missing",
          file: projectionFile.value,
        },
      ],
      unjudged: [
        { placed: location, cause: "base-not-measured" },
        { placed: debt, cause: "check-not-run" },
        { placed: location, cause: "check-not-run" },
      ],
      carried: [
        {
          place: { file: locationFile.value, index: 1 },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      ],
    });
  });

  it("lists a projection that differs from what project writes now as a projection problem", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const { runRequest } = createReportFixtures();

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      runs: [
        createEngineRun({
          hits: [],
          projection: "out-of-date",
          fileA: fileA.value,
          projectionFile: projectionFile.value,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      "projection-problems": [
        {
          scope: "projection",
          engine: ESLINT_ENGINE,
          state: "out-of-date",
          file: projectionFile.value,
        },
      ],
    });
  });

  it("counts the debt records not checked for forfeiture when forfeiture is left elsewhere", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const debtA = createDebtRecord({ file: fileA.value, index: 0, recordFile: debtFile.value });
    const debtB = createDebtRecord({ file: fileB.value, index: 1, recordFile: debtFile.value });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      touched: { measured: "elsewhere" },
      records: { ...NO_RECORDS, records: [debtA, debtB] },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unjudged: [
        { placed: debtA, cause: "check-not-run" },
        { placed: debtB, cause: "check-not-run" },
      ],
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 2 }],
    });
  });

  it("counts the debt records left to a later change, listing nothing unmeasured, when the base holds no settings file", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const debtA = createDebtRecord({ file: fileA.value, index: 0, recordFile: debtFile.value });
    const debtB = createDebtRecord({ file: fileB.value, index: 1, recordFile: debtFile.value });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      touched: { measured: "later-change" },
      records: { ...NO_RECORDS, records: [debtA, debtB] },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unmeasured: [],
      forfeited: [],
      unjudged: [
        { placed: debtA, cause: "check-not-run" },
        { placed: debtB, cause: "check-not-run" },
      ],
      assessment: [{ concern: "forfeiture", assessedBy: "later-change", debts: 2 }],
    });
  });

  it("counts the carried records left to another run when forfeiture is left elsewhere and no base was measured, listing each unjudged for its base and for the check no run held", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const carried = createCarriedLocation({
      file: fileA.value,
      index: 0,
      recordFile: locationFile.value,
    });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      touched: { measured: "elsewhere" },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: { state: "not-given" } },
        records: [carried],
      },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unjudged: [
        {
          placed: carried,
          cause: "base-not-measured",
        },
        { placed: carried, cause: "check-not-run" },
      ],
      assessment: [
        { concern: "forfeiture", assessedBy: "elsewhere", debts: 0 },
        { concern: "carried-standing", assessedBy: "elsewhere", carried: 1 },
      ],
      carried: [
        {
          place: { file: locationFile.value, index: 0 },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      ],
    });
  });

  it("lists import-unmeasured and leaves nothing to another run when forfeiture is left elsewhere but the base was given and cannot be read", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const gitFailed = {
      state: "git-failed",
      revision: "origin/main",
      failure: {
        kind: "git-failed",
        command: "git diff",
        fault: { kind: "parser-text", parser: "git", text: "fatal: bad object" },
      },
    } as const;
    const carried = createCarriedLocation({
      file: fileA.value,
      index: 0,
      recordFile: locationFile.value,
    });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      touched: { measured: "elsewhere" },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: gitFailed },
        records: [carried],
      },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unmeasured: [{ kind: "import-unmeasured", base: gitFailed }],
      unjudged: [
        { placed: carried, cause: "base-not-measured" },
        { placed: carried, cause: "check-not-run" },
      ],
      carried: [
        {
          place: { file: locationFile.value, index: 0 },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      ],
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 0 }],
    });
  });

  it("counts no carried records left to another run when forfeiture is left elsewhere but the base was measured", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
    assert(locationFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const carried = createCarriedLocation({
      file: fileA.value,
      index: 0,
      recordFile: locationFile.value,
    });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      touched: { measured: "elsewhere" },
      records: { ...NO_RECORDS, records: [carried] },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unjudged: [
        { placed: carried, cause: "base-not-measured" },
        { placed: carried, cause: "check-not-run" },
      ],
      carried: [
        {
          place: { file: locationFile.value, index: 0 },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      ],
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 0 }],
    });
  });
});

describe("createNamedRunReport, the selection and the settings", () => {
  it("lists the named choices, available checks, editions, excluded paths, and settings notes", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const distFolder = createRepoPath("dist");
    assert(distFolder.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const cast = { name: "cast-expressions", symptom: CLAIMED_TYPE_ADDRESS };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      selection: {
        ...createSelectsCast({ edition: firstEdition.value }),
        selected: [
          {
            ...createCastSelection({ edition: firstEdition.value }),
            editions: {
              declared: [firstEdition.value, secondEdition.value],
              default: firstEdition.value,
              latest: secondEdition.value,
            },
          },
        ],
        notAdopted: [
          {
            address: { ruleSet: TOOL_RULE_SET, check: "date-used-directly#clock-sources" },
            choice: { state: "not-adopted" },
          },
        ],
        notRun: [
          {
            address: { ruleSet: TOOL_RULE_SET, check: "branch-in-a-test#test-body" },
            choice: { state: "not-run" },
          },
        ],
      },
      excluded: [distFolder.value],
      notes: [{ kind: "declared-not-read", key: "layers" }],
      available: [{ name: "syntax", symptom: CLAIMED_TYPE_ADDRESS }],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      excluded: ["dist"],
      "not-adopted": [{ name: "clock-sources", symptom: CLOCK_CHECK.symptom }],
      "not-run": [{ name: "test-body", symptom: TEST_BODY_CHECK.symptom }],
      editions: [{ check: cast, engine: ESLINT_ENGINE, edition: "1", latest: "2" }],
      available: [{ name: "syntax", symptom: CLAIMED_TYPE_ADDRESS }],
      "settings-notes": [{ kind: "declared-not-read", key: "layers" }],
    });
  });

  it("notes only confined entries that cannot name a package and still passes", () => {
    const { runRequest } = createReportFixtures();
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const check = "outside-import-past-a-boundary#import-or-require";
    const selected: RunReportRequest["selection"]["selected"] = [
      {
        address: { ruleSet: TOOL_RULE_SET, check },
        exceptions: "allowed",
        editions: { declared: [edition.value], default: edition.value, latest: edition.value },
        binding: {
          address: check,
          ruleSet: TOOL_RULE_SET,
          engine: "walker",
          anchor: { kind: "file" },
          pieceRoot: "/install/pieces",
          settings: {},
          settingValues: {
            confinedOutsideDependencies: {
              kind: "text-list",
              value: ["lodash/", "unused", "./x", "@scope/pkg", "@scope"],
            },
          },
          edition: edition.value,
        },
      },
    ];

    const report = createNamedRunReport({
      ...runRequest,
      selection: { ...runRequest.selection, selected },
    });
    const verdict = runVerdictOf({ report });

    expect(report["settings-notes"]).toEqual([
      { kind: "invalid-confined-package", name: "lodash/" },
      { kind: "invalid-confined-package", name: "./x" },
      { kind: "invalid-confined-package", name: "@scope" },
    ]);
    expect(verdict).toBe("pass");
  });

  it("notes each team recipe's example that answers a form its check does not declare", () => {
    const fixtures = createReportFixtures();
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamCastCheck = {
      ...CAST_CHECK,
      symptom: { ruleSet: acme, name: "claimed-type" },
      forms: [{ name: "a-cast", fix: "Type the value where it is made." }],
    } satisfies Check;
    const teamRecipe = {
      ruleSet: acme,
      name: "typed-source",
      title: "Typed source",
      standing: "accepted",
      reason: { text: "the source knows its type", standing: "accepted" },
      examples: [
        {
          name: "a-parsed-reply",
          page: "typed-source/a-parsed-reply.md",
          answers: [{ check: teamCastCheck, form: "a-double-cast" }],
        },
      ],
    } satisfies Recipe;
    const catalogue = {
      ...fixtures.reportCatalogue,
      symptoms: [{ ...CLAIMED_TYPE, ruleSet: acme }],
      checks: [teamCastCheck],
      recipes: [teamRecipe],
    };

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      content: createRuleContent({ catalogues: [{ ruleSet: acme, catalogue }] }),
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      "settings-notes": [
        {
          kind: "example-form-undeclared",
          recipe: "acme/typed-source",
          example: "a-parsed-reply",
          check: "acme/claimed-type#cast-expressions",
          form: "a-double-cast",
        },
      ],
    });
  });

  it("notes each form a team check reports with no fix sentence", () => {
    const fixtures = createReportFixtures();
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamCastCheck = {
      ...CAST_CHECK,
      symptom: { ruleSet: acme, name: "claimed-type" },
      forms: [
        { name: "a-cast", fix: "Type the value where it is made." },
        { name: "a-cast-through-unknown", missing: "fix" },
      ],
    } satisfies Check;
    const catalogue = {
      ...fixtures.reportCatalogue,
      symptoms: [CLAIMED_TYPE, { ...CLAIMED_TYPE, ruleSet: acme }],
      checks: [CAST_CHECK, teamCastCheck],
    };

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      "settings-notes": [
        {
          kind: "form-without-a-fix",
          check: "acme/claimed-type#cast-expressions",
          form: "a-cast-through-unknown",
        },
      ],
    });
  });

  it("notes each fixtures name the checked tree found unmatched, with its entry's folders", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));
    const { runRequest } = createReportFixtures();

    const report = createNamedRunReport({
      ...runRequest,
      unmatchedFixtures: [{ folders: [paths.web], name: "test-data" }],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      "settings-notes": [{ kind: "unmatched-fixture", folders: ["web"], name: "test-data" }],
    });
  });

  it("reports each misnamed rule id the runs found", () => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const misnamed: MisnamedRuleId = {
      kind: "version-1-id",
      ruleId: "hone/no-class-authoring",
      file: fileA.value,
      line: 2,
      text: "// eslint-disable-next-line hone/no-class-authoring",
      replacedBy: ["hone/authored-class-or-this#class-keyword"],
    };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA: fileA.value,
            projectionFile: projectionFile.value,
          }),
          misnamedRuleIds: [misnamed],
        },
      ],
    });

    expect(report).toEqual({ ...EMPTY_REPORT, misnamed: [misnamed] });
  });
});

it("reports unavailable landing records in the no-new-findings assessment", () => {
  const fileA = createRepoPath("src/a.ts");
  assert(fileA.outcome === "ok");
  const fileB = createRepoPath("src/b.ts");
  assert(fileB.outcome === "ok");
  const { runRequest } = createReportFixtures();
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");

  const request: RunReportRequest = {
    ...runRequest,
    tracked: [fileA.value, fileB.value],
    answer: answerCountedFindings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingCommit.value,
    },
    records: { ...runRequest.records, base: { measured: "no", base: { state: "not-given" } } },
  };

  const report = createNamedRunReport(request);

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [{ kind: "base-unavailable" }] },
  });
});

const createCastLocationInA = (request: {
  readonly fileA: RepoPath;
  readonly locationFile: RepoPath;
}): PlacedRecord => {
  const carried = createCarriedLocation({
    file: request.fileA,
    recordFile: request.locationFile,
    index: 0,
  });
  return {
    ...carried,
    record: {
      ...carried.record,
      kind: "authorised-location",
      symptom: CAST_CHECK.symptom,
      reach: { reaches: "one-check", check: CAST_CHECK },
      file: request.fileA,
      holding: {
        held: "carried",
        lacks: [],
        standing: { judgement: "established" },
        binding: {},
      },
    },
  };
};

const createCountedCastInA = (request: {
  readonly edition: Edition;
  readonly runRequest: RunReportRequest;
  readonly fileA: RepoPath;
  readonly projectionFile: RepoPath;
}): Omit<RunReportRequest, "touched"> => {
  const castHit = createCastHit({ file: request.fileA });
  return {
    ...request.runRequest,
    answer: answerCountedFindings,
    changed: new Set([request.fileA]),
    tracked: [request.fileA],
    selection: createSelectsCast(request),
    runs: [
      {
        ...createEngineRun({
          hits: [castHit],
          projection: "current",
          fileA: request.fileA,
          projectionFile: request.projectionFile,
        }),
        measured: [castHit],
      },
    ],
  };
};

it("totals a changed file's finding held only by the proposal against a landing total of zero", () => {
  const fileA = createRepoPath("src/a.ts");
  assert(fileA.outcome === "ok");
  const projectionFile = createRepoPath("hone.eslint.mjs");
  assert(projectionFile.outcome === "ok");
  const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
  assert(locationFile.outcome === "ok");
  const castLocationInA = createCastLocationInA({
    fileA: fileA.value,
    locationFile: locationFile.value,
  });
  const { runRequest } = createReportFixtures();
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    runRequest,
    fileA: fileA.value,
    projectionFile: projectionFile.value,
  });

  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA.value]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [castLocationInA] },
  };

  const castFinding = createCastFinding({ file: fileA.value });

  const report = createNamedRunReport(request);

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    answered: [{ finding: castFinding, by: [castLocationInA] }],
    carried: [{ place: castLocationInA.place, lacks: [], standing: { judgement: "established" } }],
    checkTotals: [{ check: CAST_HIT.check, landing: 0, observed: 1, files: [fileA.value] }],
    debtComparison: {
      revision: landingCommit.value,
      issues: [
        { kind: "increased", check: CAST_HIT.check, files: [fileA.value], ceiling: 0, observed: 1 },
      ],
    },
  });
});

it("leaves out of the totals a finding answered by a landing location", () => {
  const fileA = createRepoPath("src/a.ts");
  assert(fileA.outcome === "ok");
  const projectionFile = createRepoPath("hone.eslint.mjs");
  assert(projectionFile.outcome === "ok");
  const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
  assert(locationFile.outcome === "ok");
  const castLocationInA = createCastLocationInA({
    fileA: fileA.value,
    locationFile: locationFile.value,
  });
  const { runRequest } = createReportFixtures();
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    runRequest,
    fileA: fileA.value,
    projectionFile: projectionFile.value,
  });

  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA.value]),
      landingRevision: landingCommit.value,
    },
    records: {
      ...NO_RECORDS,
      records: [castLocationInA],
      base: { measured: "yes", placements: [castLocationInA] },
    },
  };

  const castFinding = createCastFinding({ file: fileA.value });

  const report = createNamedRunReport(request);

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    answered: [{ finding: castFinding, by: [castLocationInA] }],
    carried: [{ place: castLocationInA.place, lacks: [], standing: { judgement: "established" } }],
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [] },
  });
});

it.each([
  { touched: { measured: "yes", paths: new Set<RepoPath>() }, standing: { standing: "applied" } },
  {
    touched: { measured: "no", base: { state: "not-given" } },
    standing: { standing: "applied" },
  },
  { touched: { measured: "elsewhere" }, standing: { standing: "left-to-another-run" } },
  { touched: { measured: "later-change" }, standing: { standing: "left-to-a-later-change" } },
] as const)(
  "lists each check whose forfeiture overrides the repository's as $standing.standing when the touched set is measured $touched.measured",
  ({ touched, standing }) => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const fileB = createRepoPath("src/b.ts");
    assert(fileB.outcome === "ok");
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const request: RunReportRequest = {
      ...runRequest,
      tracked: [fileA.value, fileB.value],
      touched,
      selection: {
        ...createSelectsCast({ edition: firstEdition.value }),
        selected: [
          {
            ...createCastSelection({ edition: firstEdition.value }),
            forfeiture: "no-new-findings",
          },
        ],
      },
    };
    const expected: CheckForfeiture = {
      check: { name: "cast-expressions", symptom: CLAIMED_TYPE_ADDRESS },
      forfeiture: "no-new-findings",
      ...standing,
    };

    const report = createNamedRunReport(request);

    expect(report.forfeitures).toEqual([expected]);
  },
);

it("lists each check whose override the run's own forfeiture replaced, with the forfeiture that replaced it", () => {
  const fileA = createRepoPath("src/a.ts");
  assert(fileA.outcome === "ok");
  const fileB = createRepoPath("src/b.ts");
  assert(fileB.outcome === "ok");
  const { runRequest } = createReportFixtures();
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const request: RunReportRequest = {
    ...runRequest,
    tracked: [fileA.value, fileB.value],
    touched: { measured: "elsewhere" },
    selection: {
      ...createSelectsCast({ edition: firstEdition.value }),
      selected: [
        {
          ...createCastSelection({ edition: firstEdition.value }),
          replaced: { forfeiture: "no-new-findings", by: "this-run" },
        },
        {
          ...createCastSelection({ edition: firstEdition.value }),
          address: { ruleSet: TOOL_RULE_SET, check: "date-used-directly#clock-sources" },
          replaced: { forfeiture: "no-new-findings", by: "this-run" },
        },
      ],
    },
  };

  const report = createNamedRunReport(request);

  expect(report).toEqual({
    ...EMPTY_REPORT,
    assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 0 }],
    forfeitures: [
      {
        check: { name: "cast-expressions", symptom: CLAIMED_TYPE_ADDRESS },
        forfeiture: "no-new-findings",
        standing: "replaced",
        by: "this-run",
      },
      {
        check: {
          name: "clock-sources",
          symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
        },
        forfeiture: "no-new-findings",
        standing: "replaced",
        by: "this-run",
      },
    ],
  });
});

const PAYING_CAST: CountedChecks = {
  checks: new Set(["deep-nesting#nesting-depth"]),
  symptoms: new Set(["deep-nesting"]),
};

const COUNTED_CAST: CountedChecks = {
  checks: new Set(["claimed-type#cast-expressions"]),
  symptoms: new Set(["claimed-type"]),
};

it.each([
  {
    holding: "pays on touch",
    counted: PAYING_CAST,
    createExpected: (debtInA: PlacedRecord, castFinding: CheckFinding) => ({
      forfeited: [debtInA],
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      symptoms: [CLAIMED_TYPE_ADDRESS],
    }),
  },
  {
    holding: "is held to its count",
    counted: COUNTED_CAST,
    createExpected: (debtInA: PlacedRecord, castFinding: CheckFinding) => ({
      answered: [{ finding: castFinding, by: [debtInA] }],
      checkTotals: [{ check: CAST_HIT.check, landing: 0, observed: 1, files: [castFinding.file] }],
      debtComparison: {
        revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0",
        issues: [
          {
            kind: "whole-symptom",
            symptom: "claimed-type",
            file: castFinding.file,
            held: "on-a-touched-file",
          },
          {
            kind: "increased",
            check: CAST_HIT.check,
            ceiling: 0,
            observed: 1,
            files: [castFinding.file],
          },
        ],
      },
      debtCounts: [
        {
          place: debtInA.place,
          debt: {
            kind: "debt",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
            reach: { reaches: "whole-symptom" },
            file: castFinding.file,
            findings: 1,
            holding: { held: "stated" },
          },
          answered: 1,
          checks: [{ check: CAST_HIT.check, answered: 1 }],
        },
      ],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
    }),
  },
] as const)(
  "forfeits a touched file's debt only when its check $holding",
  ({ counted, createExpected }) => {
    const fileA = createRepoPath("src/a.ts");
    assert(fileA.outcome === "ok");
    const projectionFile = createRepoPath("hone.eslint.mjs");
    assert(projectionFile.outcome === "ok");
    const debtFile = createRepoPath("hone-records/debt/claimed-type.json");
    assert(debtFile.outcome === "ok");
    const castFinding = createCastFinding({ file: fileA.value });
    const { runRequest } = createReportFixtures();
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const countedCastInA = createCountedCastInA({
      edition: firstEdition.value,
      runRequest,
      fileA: fileA.value,
      projectionFile: projectionFile.value,
    });
    const debtInA = createDebtRecord({ file: fileA.value, index: 0, recordFile: debtFile.value });
    const expected = createExpected(debtInA, castFinding);
    const request: RunReportRequest = {
      ...countedCastInA,
      answer: createCountedChecksAnswerer({ counted }),
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([fileA.value]),
        landingRevision: landingCommit.value,
      },
      records: {
        ...NO_RECORDS,
        records: [debtInA],
        base: { measured: "yes", placements: [debtInA] },
      },
    };

    const report = createNamedRunReport(request);

    expect(report).toEqual({
      ...EMPTY_REPORT,
      judged: "counted-debt",
      checkTotals: [],
      debtComparison: { revision: landingCommit.value, issues: [] },
      ...expected,
    });
  },
);

it("leaves a check that pays on touch out of the count comparison", () => {
  const fileA = createRepoPath("src/a.ts");
  assert(fileA.outcome === "ok");
  const projectionFile = createRepoPath("hone.eslint.mjs");
  assert(projectionFile.outcome === "ok");
  const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
  assert(locationFile.outcome === "ok");
  const castLocationInA = createCastLocationInA({
    fileA: fileA.value,
    locationFile: locationFile.value,
  });
  const { runRequest } = createReportFixtures();
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    runRequest,
    fileA: fileA.value,
    projectionFile: projectionFile.value,
  });
  const request: RunReportRequest = {
    ...countedCastInA,
    answer: createCountedChecksAnswerer({ counted: PAYING_CAST }),
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA.value]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [castLocationInA] },
  };

  const castFinding = createCastFinding({ file: fileA.value });

  const report = createNamedRunReport(request);

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    answered: [{ finding: castFinding, by: [castLocationInA] }],
    carried: [{ place: castLocationInA.place, lacks: [], standing: { judgement: "established" } }],
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [] },
  });
});

it("refuses unmeasured files in the engine's verified scope", () => {
  const fileA = createRepoPath("src/a.ts");
  assert(fileA.outcome === "ok");
  const fileB = createRepoPath("src/b.ts");
  assert(fileB.outcome === "ok");
  const projectionFile = createRepoPath("hone.eslint.mjs");
  assert(projectionFile.outcome === "ok");
  const config = createRepoPath("tsconfig.json");
  assert(config.outcome === "ok");
  const output = createRepoPath("hone.eslint.d.mts");
  assert(output.outcome === "ok");
  const castHit = createCastHit({ file: fileA.value });
  const { runRequest } = createReportFixtures();
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selectsCast = createSelectsCast({ edition: firstEdition.value });
  const run: NamedEngineRun = {
    ...createEngineRun({
      hits: [],
      projection: "current",
      fileA: fileA.value,
      projectionFile: projectionFile.value,
    }),
    coverage: {
      kind: "scoped",
      candidateFiles: [fileA.value, fileB.value, config.value, output.value],
      inapplicable: [{ check: CAST_HIT.check, file: fileB.value, ruleSet: TOOL_RULE_SET }],
    },
    measured: [castHit],
    comparedOutputs: [output.value],
  };
  const request: RunReportRequest = {
    ...runRequest,
    answer: answerCountedFindings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingCommit.value,
    },
    changed: new Set([fileA.value, fileB.value, config.value, output.value]),
    tracked: [fileA.value, fileB.value, config.value, output.value],
    selection: selectsCast,
  };

  const report = createNamedRunReport({ ...request, runs: [run] });

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: {
      revision: landingCommit.value,
      issues: [{ kind: "unmeasured", check: CAST_HIT.check, file: config.value }],
    },
  });
});

it("names the check that needs types as left to another run, asking no findings of its engine", () => {
  const repoPaths = { fileA: "src/a.ts", projectionFile: "hone.oxlint.json" };
  assert(areRepoPaths(repoPaths));
  const { fileA, projectionFile } = repoPaths;
  const { runRequest } = createReportFixtures();
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selection = createCastSelection({ edition: firstEdition.value });
  const run: NamedEngineRun = {
    ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
    coverage: { kind: "scoped", candidateFiles: [fileA], inapplicable: [] },
    measured: [],
  };

  const report = createNamedRunReport({
    ...runRequest,
    typedChecks: "elsewhere",
    answer: answerCountedFindings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingCommit.value,
    },
    changed: new Set([fileA]),
    tracked: [fileA],
    selection: {
      ...createSelectsCast({ edition: firstEdition.value }),
      selected: [{ ...selection, binding: { ...selection.binding, typeNeed: "needs-types" } }],
    },
    runs: [run],
  });

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [] },
    assessment: [
      {
        concern: "typed-checks",
        assessedBy: "elsewhere",
        checks: [{ name: "cast-expressions", symptom: CAST_CHECK.symptom }],
      },
    ],
  });
});

it.each([
  {
    conventions: ["vendored"],
    changes: { measured: "no", base: { state: "not-given" } },
    assessment: [
      {
        concern: "vendored-changes",
        assessedBy: "elsewhere",
        checks: [{ name: "cast-expressions", symptom: CAST_CHECK.symptom }],
      },
    ],
  },
  { conventions: ["vendored"], changes: { measured: "yes", folders: [] }, assessment: [] },
  {
    conventions: ["layers"],
    changes: { measured: "no", base: { state: "not-given" } },
    assessment: [],
  },
] as const)(
  "answers $assessment for a check that reads $conventions when the vendored changes are $changes",
  ({ conventions, changes, assessment }) => {
    const repoPaths = { fileA: "src/a.ts", projectionFile: "hone.oxlint.json" };
    assert(areRepoPaths(repoPaths));
    const { fileA, projectionFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selection = createCastSelection({ edition: firstEdition.value });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA],
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
          measured: [{ check: CAST_HIT.check, ruleSet: CAST_HIT.ruleSet, file: fileA }],
        },
      ],
      readVendoredChanges: () => changes,
      selection: {
        ...createSelectsCast({ edition: firstEdition.value }),
        selected: [{ ...selection, binding: { ...selection.binding, conventions } }],
      },
    });

    expect(report).toEqual({ ...EMPTY_REPORT, assessment });
  },
);

it.each([
  {
    conventions: ["vendored"],
    base: {
      state: "git-failed",
      revision: "origin/main",
      failure: {
        kind: "git-failed",
        command: "git show",
        fault: { kind: "parser-text", parser: "git", text: "bad object" },
      },
    },
  },
  {
    conventions: ["vendored"],
    base: { state: "without-merge-base", revision: "origin/main" },
  },
] as const)(
  "reports the vendored changes unmeasured, not left elsewhere, when the base is $base.state",
  ({ conventions, base }) => {
    const repoPaths = { fileA: "src/a.ts", projectionFile: "hone.oxlint.json" };
    assert(areRepoPaths(repoPaths));
    const { fileA, projectionFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selection = createCastSelection({ edition: firstEdition.value });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA],
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
          measured: [{ check: CAST_HIT.check, ruleSet: CAST_HIT.ruleSet, file: fileA }],
        },
      ],
      readVendoredChanges: () => ({ measured: "no", base }),
      selection: {
        ...createSelectsCast({ edition: firstEdition.value }),
        selected: [{ ...selection, binding: { ...selection.binding, conventions } }],
      },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unmeasured: [{ kind: "vendored-changes-unmeasured", base }],
    });
  },
);

it("calls debt on a check left to another run unjudged for its file, not stale", () => {
  const repoPaths = {
    fileA: "src/a.ts",
    projectionFile: "hone.oxlint.json",
    debtFile: "hone-records/debt/claimed-type.json",
  };
  assert(areRepoPaths(repoPaths));
  const { fileA, projectionFile, debtFile } = repoPaths;
  const { runRequest } = createReportFixtures();
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selection = createCastSelection({ edition: firstEdition.value });
  const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

  const report = createNamedRunReport({
    ...runRequest,
    typedChecks: "elsewhere",
    tracked: [fileA],
    selection: {
      ...createSelectsCast({ edition: firstEdition.value }),
      selected: [{ ...selection, binding: { ...selection.binding, typeNeed: "needs-types" } }],
    },
    records: { ...NO_RECORDS, records: [debt] },
    runs: [
      {
        ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
        measured: [],
      },
    ],
  });

  expect(report).toEqual({
    ...EMPTY_REPORT,
    unjudged: [{ placed: debt, cause: "file-not-measured" }],
    assessment: [
      {
        concern: "typed-checks",
        assessedBy: "elsewhere",
        checks: [{ name: "cast-expressions", symptom: CAST_CHECK.symptom }],
      },
    ],
  });
});

it.each([
  {
    typedChecks: "elsewhere",
    reported: {
      assessment: [
        {
          concern: "typed-checks",
          assessedBy: "elsewhere",
          checks: [{ name: "cast-expressions", symptom: CAST_CHECK.symptom }],
        },
      ],
    },
  },
  { typedChecks: "this-run", reported: { assessment: [] } },
  { typedChecks: undefined, reported: { assessment: [] } },
] as const)(
  "names only the check that needs types as left to another run, and only when typed checks are left to $typedChecks",
  ({ typedChecks, reported }) => {
    const repoPaths = { file: "src/a.ts", projectionFile: "hone.oxlint.json" };
    assert(areRepoPaths(repoPaths));
    const { file, projectionFile } = repoPaths;
    const { runRequest } = createReportFixtures();
    const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landingCommit.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const { binding, ...cast } = createCastSelection({ edition: firstEdition.value });
    const testBody = "branch-in-a-test#test-body";

    const report = createNamedRunReport({
      ...runRequest,
      typedChecks,
      answer: answerCountedFindings,
      touched: {
        measured: "pinned-ancestor",
        paths: new Set(),
        landingRevision: landingCommit.value,
      },
      changed: new Set([file]),
      tracked: [file],
      selection: {
        ...createSelectsCast({ edition: firstEdition.value }),
        selected: [
          { ...cast, binding: { ...binding, typeNeed: "needs-types" } },
          {
            ...cast,
            address: { ruleSet: TOOL_RULE_SET, check: testBody },
            binding: { ...binding, address: testBody },
          },
        ],
      },
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA: file, projectionFile }),
          measured: [
            { check: binding.address, file, ruleSet: TOOL_RULE_SET },
            { check: testBody, file, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      ...reported,
      judged: "counted-debt",
      checkTotals: [],
      debtComparison: { revision: landingCommit.value, issues: [] },
    });
  },
);

it("refuses a stale projection in the engine's verified scope", () => {
  const files = { fileA: "src/a.ts", fileB: "src/b.ts", projectionFile: "hone.eslint.mjs" };
  assert(areRepoPaths(files));
  const { fileA, fileB, projectionFile } = files;
  const castHit = createCastHit({ file: fileA });
  const { runRequest } = createReportFixtures();
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selectsCast = createSelectsCast({ edition: firstEdition.value });
  const run: NamedEngineRun = {
    ...createEngineRun({
      hits: [],
      projection: "current",
      fileA,
      projectionFile,
    }),
    coverage: {
      kind: "scoped",
      candidateFiles: [fileA, fileB],
      inapplicable: [{ check: CAST_HIT.check, file: fileB, ruleSet: TOOL_RULE_SET }],
    },
    measured: [castHit],
  };
  const request: RunReportRequest = {
    ...runRequest,
    answer: answerCountedFindings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingCommit.value,
    },
    changed: new Set([fileA, fileB]),
    tracked: [fileA, fileB],
    selection: selectsCast,
  };

  const report = createNamedRunReport({
    ...request,
    runs: [{ ...run, projection: "out-of-date", projectionFile }],
  });

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    "projection-problems": [
      {
        scope: "projection",
        engine: ESLINT_ENGINE,
        state: "out-of-date",
        file: projectionFile,
      },
    ],
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [{ kind: "projection-unmeasured" }] },
  });
});

it("refuses a counted report when a child run did not report candidate scope", () => {
  const fileA = createRepoPath("src/a.ts");
  assert(fileA.outcome === "ok");
  const projectionFile = createRepoPath("hone.eslint.mjs");
  assert(projectionFile.outcome === "ok");
  const castHit = createCastHit({ file: fileA.value });
  const { runRequest } = createReportFixtures();
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selectsCast = createSelectsCast({ edition: firstEdition.value });

  const report = createNamedRunReport({
    ...runRequest,
    answer: answerCountedFindings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingCommit.value,
    },
    tracked: [fileA.value],
    selection: selectsCast,
    runs: [
      {
        ...createEngineRun({
          hits: [],
          projection: "current",
          fileA: fileA.value,
          projectionFile: projectionFile.value,
        }),
        coverage: { kind: "scope-unavailable" },
        measured: [castHit],
      },
    ],
  });

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: {
      revision: landingCommit.value,
      issues: [{ kind: "coverage-unavailable", engines: [ESLINT] }],
    },
  });
});

it("hands the landing's file-wide directives to the comparison, which leaves the pair out of the totals", () => {
  const fileA = createRepoPath("src/a.ts");
  assert(fileA.outcome === "ok");
  const projectionFile = createRepoPath("hone.eslint.mjs");
  assert(projectionFile.outcome === "ok");
  const locationFile = createRepoPath("hone-records/authorised-locations/claimed-type.json");
  assert(locationFile.outcome === "ok");
  const castLocationInA = createCastLocationInA({
    fileA: fileA.value,
    locationFile: locationFile.value,
  });
  const { runRequest } = createReportFixtures();
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    runRequest,
    fileA: fileA.value,
    projectionFile: projectionFile.value,
  });
  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA.value]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [castLocationInA] },
    landing: [
      { check: CAST_HIT.check, file: fileA.value, ruleSet: CAST_HIT.ruleSet, landing: "file-wide" },
    ],
  };

  const report = createNamedRunReport(request);
  assert(report.judged === "counted-debt", "the report compares counts");

  expect({
    checkTotals: report.checkTotals,
    debtComparison: report.debtComparison,
  }).toEqual({
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [] },
  });
});

describe("mapSettingsToReportSettings", () => {
  it("hands the report the selection, its excluded paths, the fixture and vendored folders, generated, the notes and the available checks", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const sdk = createRepoPath("vendor/sdk");
    assert(sdk.outcome === "ok");
    const vendored = [{ folder: sdk.value, outsideParty: "acme", version: "2.1.0" }];
    const generated = [{ files: ["src/generated"], outsideParty: "openapi" }];
    const notes = [{ kind: "declared-not-read", key: "layers" }] as const;
    const available = [{ name: "clock-sources", symptom: CLOCK_CHECK.symptom }];
    const selection = {
      selected: [],
      notRun: [],
      notAdopted: [],
      excluded: [dist.value],
      eslintConfigRoots: [],
    };
    const settings: NamedSettingsReading = {
      content: createRuleContent({ catalogues: [] }),
      runSettings: { reportOutput: "full", assessment: { forfeiture: "this-run" } },
      eslintConfigLookup: { lookup: "detected" },
      eslintProjectionKind: "mjs",
      target: undefined,
      conventions: {
        ...DEFAULT_CONVENTIONS,
        generated,
        fixtures: [{ folders: ["."], names: ["testdata"] }],
        vendored,
      },
      notes,
      available,
      selection,
    };

    const reportSettings = mapSettingsToReportSettings({ settings });

    expect(reportSettings).toEqual({
      selection,
      excluded: [dist.value],
      fixtures: [{ folders: ["."], names: ["testdata"] }],
      vendored,
      generated,
      notes,
      available,
    });
  });
});

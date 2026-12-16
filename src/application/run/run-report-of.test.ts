import { assert, describe, expect, it } from "vitest";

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
  RecordsReading,
  RefusedRecord,
  SymptomReach,
} from "../../domain/records/hone-records/hone-record.ts";
import type {
  CheckForfeiture,
  OverrideStanding,
  RunReport,
} from "../../domain/report/run-report.ts";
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
import { createTeamRuleSet } from "../../domain/rule-set/rule-set-facts.ts";
import type { BoundCheckHit, BoundCheckException } from "../../domain/runner/check-observations.ts";
import type { ChecksSliceProblem, MisnamedRuleId } from "../../domain/runner/checks-run-report.ts";
import { DEFAULT_CONVENTIONS } from "../../domain/settings/conventions.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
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
  mechanism: ESLINT,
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
      recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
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
  mechanism: ESLINT,
  hits: request.hits,
  nativeExceptions: [],
  coverableKinds: ["config-override", "inline-disable"],
  ...createProjections({ projectionFile: request.projectionFile })[request.projection],
  coverage: { kind: "scoped", candidateFiles: [request.fileA], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: request.hits,
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const createTeamCastSelected = (request: {
  readonly castSelection: RunReportRequest["selection"]["selected"][number];
  readonly castCheck: Check;
  readonly castExpressions: ClauseAddress;
  readonly acme: TeamRuleSet;
}) => {
  const teamCastCheck: Check = {
    ...request.castCheck,
    symptom: { ruleSet: request.acme, name: "claimed-type" },
    clause: { ...request.castExpressions, ruleSet: request.acme },
  };
  const teamSelected: RunReportRequest["selection"]["selected"][number] = {
    ...request.castSelection,
    address: { ruleSet: request.acme, check: "claimed-type#cast-expressions" },
    check: teamCastCheck,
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
    holding: { held: "stated" },
  },
});

const createCastSelection = (request: {
  readonly edition: Edition;
  readonly castExpressions: ClauseAddress;
}) =>
  ({
    address: { ruleSet: TOOL_RULE_SET, check: "claimed-type#cast-expressions" },
    check: { ...CAST_CHECK, clause: request.castExpressions },
    exceptions: "allowed",
    binding: {
      address: "claimed-type#cast-expressions",
      ruleSet: TOOL_RULE_SET,
      engine: "eslint",
      checkOptions: { kind: "none" },
      anchor: { kind: "file" },
      pieceRoot: "/install/pieces",
      settings: {},
      checkSettings: {},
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
  readonly castExpressions: ClauseAddress;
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
      entry: {},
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

const REPORT_ADDRESSES = [
  "CD-17#clock-sources",
  "CD-27#test-body-logic",
  "CD-2#cast-expressions",
] as const;

const RUN_PATHS = ["src/a.ts", "src/b.ts", "hone.eslint.mjs"] as const;

const createReportCatalogue = (request: {
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly castExpressions: ClauseAddress;
}) => {
  const clockCheck: Check = { ...CLOCK_CHECK, clause: request.clockSources };
  const testBodyCheck: Check = { ...TEST_BODY_CHECK, clause: request.testBodyLogic };
  const castCheck: Check = { ...CAST_CHECK, clause: request.castExpressions };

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
    checks: [clockCheck, testBodyCheck, castCheck],
    namedBans: [{ outsideDependency: "lodash" }],
  };

  return { clockCheck, testBodyCheck, castCheck, reportCatalogue };
};

const createReportFixtures = (request: {
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly castExpressions: ClauseAddress;
}) => {
  const catalogue = createReportCatalogue(request);

  const runRequest: RunReportRequest = {
    answer: answerFindings,
    available: [],
    selection: { selected: [], notAdopted: [], notRun: [], excluded: [], eslintConfigRoots: [] },
    excluded: [],
    fixtures: [],
    fixtureFiles: [],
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
    unmatchedExcludes: [],
    content: createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: catalogue.reportCatalogue }],
    }),
    engines: createCheckEngines({
      catalogues: [
        {
          checks: [
            { ...catalogue.clockCheck, heldSymptom: DATE_USED_DIRECTLY },
            { ...catalogue.testBodyCheck, heldSymptom: BRANCH_IN_A_TEST },
            { ...catalogue.castCheck, heldSymptom: CLAIMED_TYPE },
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

describe("createNamedRunReport, findings and records", () => {
  it("names the nested folder once when the not-included projection measured nothing", () => {
    const repoPaths = everyOk({
      entries: ["src/a.ts", "src/b.ts", "hone.eslint.mjs", "packages/web"] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, nested] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "not-included", fileA, projectionFile }),
          nestedConfigurations: [nested],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unmeasured: [
        {
          kind: "engine-not-run",
          engine: { name: ESLINT },
          projection: "not-included",
          file: projectionFile,
          nestedConfigurations: [nested],
          recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
        },
      ],
      assessment: [],
    });
  });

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
    "reports measured-nothing, without naming the nested folder, when the $projection projection measured nothing",
    ({ projection, problems }) => {
      const repoPaths = everyOk({
        entries: ["src/a.ts", "src/b.ts", "hone.eslint.mjs", "packages/web"] as const,
        resolve: createRepoPath,
      });
      assert(repoPaths.outcome === "ok");
      const [fileA, fileB, projectionFile, nested] = repoPaths.value;
      const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [clockSources, testBodyLogic, castExpressions] = addresses.value;
      const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");

      const report = createNamedRunReport({
        ...runRequest,
        selection: createSelectsCast({ edition: firstEdition.value, castExpressions }),
        tracked: [fileA, fileB],
        runs: [
          {
            ...createEngineRun({ hits: [], projection, fileA, projectionFile }),
            nestedConfigurations: [nested],
          },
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

  it("keeps a nested projection gap as a partial assessment beside parent findings", () => {
    const repoPaths = everyOk({
      entries: ["src/a.ts", "src/b.ts", "hone.eslint.mjs", "packages/web"] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, nested] = repoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      runs: [
        {
          ...createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile }),
          measured: [{ check: CAST_HIT.check, file: fileA, ruleSet: TOOL_RULE_SET }],
          nestedConfigurations: [nested],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      symptoms: [CLAIMED_TYPE_ADDRESS],
      assessment: [{ concern: "nested-projection", engine: { name: ESLINT }, folders: [nested] }],
    });
  });

  it("reports a finding no record answers, naming its mechanism, with the note of its symptom", () => {
    const repoPaths = everyOk({ entries: RUN_PATHS, resolve: createRepoPath });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile] = repoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      runs: [createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile })],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      symptoms: [CLAIMED_TYPE_ADDRESS],
    });
  });

  it("lists a symptom once when findings of its check fall in several files", () => {
    const repoPaths = everyOk({ entries: RUN_PATHS, resolve: createRepoPath });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile] = repoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const secondHit: BoundCheckHit = { ...castHit, file: fileB };
    const findings = [createCastFinding({ file: fileA }), createCastFinding({ file: fileB })];

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      runs: [
        createEngineRun({
          hits: [castHit, secondHit],
          projection: "current",
          fileA,
          projectionFile,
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
    const repoPaths = everyOk({ entries: RUN_PATHS, resolve: createRepoPath });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile] = repoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const castSelection = createCastSelection({ edition: firstEdition.value, castExpressions });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const { teamCastCheck, teamSelected } = createTeamCastSelected({
      castSelection,
      castCheck: fixtures.castCheck,
      castExpressions,
      acme,
    });
    const teamHit: BoundCheckHit = { ...castHit, ruleSet: acme, file: fileB };
    const findings = [
      createCastFinding({ file: fileA }),
      { ...createCastFinding({ file: fileB }), ruleSet: acme },
    ];
    const catalogue = {
      ...fixtures.reportCatalogue,
      symptoms: [CLAIMED_TYPE, teamClaimedType],
      checks: [fixtures.castCheck, teamCastCheck],
    };

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      tracked: [fileA, fileB],
      selection: { ...fixtures.runRequest.selection, selected: [castSelection, teamSelected] },
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
      engines: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...fixtures.castCheck, heldSymptom: CLAIMED_TYPE },
              { ...teamCastCheck, heldSymptom: teamClaimedType },
            ],
          },
        ],
      }),
      runs: [
        createEngineRun({ hits: [castHit, teamHit], projection: "current", fileA, projectionFile }),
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
    const repoPaths = everyOk({ entries: RUN_PATHS, resolve: createRepoPath });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile] = repoPaths.value;
    const castFinding = createCastFinding({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const castSelection = createCastSelection({ edition: firstEdition.value, castExpressions });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const { teamCastCheck, teamSelected } = createTeamCastSelected({
      castSelection,
      castCheck: fixtures.castCheck,
      castExpressions,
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
      checks: [fixtures.castCheck, teamCastCheck],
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
              { ...fixtures.castCheck, heldSymptom: CLAIMED_TYPE },
              { ...teamCastCheck, heldSymptom: teamClaimedType },
            ],
          },
        ],
      }),
      runs: [createEngineRun({ hits: [teamHit], projection: "current", fileA, projectionFile })],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [teamFinding],
      debtFindingCounts: createFindingCounts({ findings: [teamFinding] }),
      symptoms: [{ ruleSet: acme, name: "claimed-type" }],
    });
  });

  it("counts measured findings for both owners of the same local check", () => {
    const repoPaths = everyOk({ entries: RUN_PATHS, resolve: createRepoPath });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(repoPaths.outcome === "ok");
    assert(addresses.outcome === "ok");
    const [fileA, , projectionFile] = repoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const pin = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    const acme = createTeamRuleSet({ name: "acme" });
    assert(pin.outcome === "ok");
    assert(acme !== undefined);
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const cast = createCastSelection({ edition: edition.value, castExpressions });
    const teamCheck = {
      ...fixtures.castCheck,
      symptom: { ...fixtures.castCheck.symptom, ruleSet: acme },
      clause: { ...castExpressions, ruleSet: acme },
      heldSymptom: { ...CLAIMED_TYPE, ruleSet: acme },
      engines: [WALKER],
    };
    const selected: RunReportRequest["selection"]["selected"][number] = {
      ...cast,
      check: teamCheck,
      address: { ruleSet: acme, check: CAST_HIT.check },
      binding: { ...cast.binding, ruleSet: acme, engine: "walker" },
    };
    const teamHit = { ...castHit, ruleSet: acme };
    const engines = createCheckEngines({
      catalogues: [{ checks: [{ ...fixtures.castCheck, heldSymptom: CLAIMED_TYPE }, teamCheck] }],
    });
    const increased = { kind: "increased", ceiling: 0, observed: 1, files: [fileA] } as const;

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      answer: answerCountedFindings,
      ...engines,
      selection: { ...fixtures.runRequest.selection, selected: [cast, selected] },
      touched: { measured: "pinned-ancestor", paths: new Set([fileA]), landingRevision: pin.value },
      changed: new Set([fileA]),
      runs: [
        createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile }),
        {
          ...createEngineRun({ hits: [teamHit], projection: "none", fileA, projectionFile }),
          mechanism: "walker",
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
    const repoPaths = everyOk({ entries: RUN_PATHS, resolve: createRepoPath });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const clockHit: BoundCheckHit = {
      ruleSet: "hone",
      check: "date-used-directly#clock-sources",
      file: fileA,
      anchor: { line: 2, column: 0 },
      snippet: "startedAt",
    };

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      tracked: [fileA, fileB],
      selection: {
        ...fixtures.runRequest.selection,
        selected: [
          {
            address: { ruleSet: TOOL_RULE_SET, check: "date-used-directly#clock-sources" },
            check: fixtures.clockCheck,
            exceptions: "allowed",
            binding: {
              address: "date-used-directly#clock-sources",
              ruleSet: TOOL_RULE_SET,
              engine: "walker",
              anchor: { kind: "file" },
              pieceRoot: "/install/pieces",
              settings: {},
              checkSettings: {},
              edition: edition.value,
            },
            editions: { declared: [edition.value], default: edition.value, latest: edition.value },
          },
        ],
      },
      runs: [
        {
          ...createEngineRun({ hits: [clockHit], projection: "current", fileA, projectionFile }),
          mechanism: "walker",
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [{ ...clockHit, mechanism: "walker", ruleSet: TOOL_RULE_SET }],
      debtFindingCounts: createFindingCounts({ findings: [clockHit] }),
      symptoms: [{ ruleSet: TOOL_RULE_SET, name: "date-used-directly" }],
    });
  });

  it("reports a finding a record answers as answered, the record as not stale, and the findings the debt answers as its count", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile })],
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, locationFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const location = createCarriedLocation({ file: fileA, index: 0, recordFile: locationFile });
    const disable: BoundCheckException = {
      ruleSet: "hone",
      kind: "inline-disable",
      check: "claimed-type#cast-expressions",
      file: fileA,
      line: 3,
      text: "// eslint-disable-next-line",
      reach: "one-check",
      extent: "lines",
    };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      records: { ...NO_RECORDS, records: [location] },
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
          nativeExceptions: [disable],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      held: [{ exception: { ...disable, mechanism: ESLINT }, by: [location] }],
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const extraRepoPaths = everyOk({
      entries: ["dist", "coverage"] as const,
      resolve: createRepoPath,
    });
    assert(extraRepoPaths.outcome === "ok");
    const [distFolder, coverageFolder] = extraRepoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileB, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      unmatchedExcludes: [distFolder, coverageFolder],
      runs: [
        {
          ...createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile }),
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
      stale: [
        { kind: "record", record: { placed: debt, reason: "credited-nothing" } },
        { kind: "exclude", exclude: distFolder },
        { kind: "exclude", exclude: coverageFolder },
      ],
      symptoms: [CLAIMED_TYPE_ADDRESS],
    });
  });

  it("reports each authorised location whose binding lacks a specific its findings report as stale, after the exclude entries", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/authorised-locations/claimed-type.json",
        "dist",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, locationFile, distFolder] = repoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const location = createCarriedLocation({ file: fileA, index: 0, recordFile: locationFile });
    const answer = createTouchedDebtAnswer({
      findings: [castFinding],
      lacking: [{ placed: location, lacking: ["target-type"] }],
      unreported: [],
    });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      answer,
      selection: selectsCast,
      unmatchedExcludes: [distFolder],
      runs: [createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile })],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      symptoms: [CLAIMED_TYPE_ADDRESS],
      stale: [
        { kind: "exclude", exclude: distFolder },
        { kind: "lacking-binding", lacking: { placed: location, lacking: ["target-type"] } },
      ],
    });
  });

  it("reports each authorised location binding a specific its check's edition does not report as stale, naming the edition its binding reports it from", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "hone.eslint.mjs",
        "hone-records/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, projectionFile, locationFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [firstEdition, secondEdition] = editions.value;
    const castSelection = createCastSelection({ edition: firstEdition, castExpressions });
    const castBinding = {
      ...castSelection.binding,
      findingSpecificsFrom: { "target-type": secondEdition },
    };
    const selectsCast = {
      ...createSelectsCast({ edition: firstEdition, castExpressions }),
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
      runs: [createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile })],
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileB, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile }),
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [createEngineRun({ hits: [], projection: "not-included", fileA, projectionFile })],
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
          nestedConfigurations: [],
          recovery: { kind: "engine-instructions", detail: "the projected rules must come last" },
        },
      ],
    });
  });

  it("calls a record unjudged for its file, not stale, when a package slice is missing and the engine measured no file under a current root projection, and says the engine measured nothing", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
        "packages/a/hone.eslint.mjs",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile, packageProjection] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });
    const missingSlice: ChecksSliceProblem = {
      file: packageProjection,
      state: "missing",
    };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [createEngineRun({ hits: [], projection: "out-of-date", fileA, projectionFile })],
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileB, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      tracked: [fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      excluded: [fileA],
      tracked: [fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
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
    const repoPaths = everyOk({
      entries: [
        "src/fixtures/order.ts",
        "src/fixtures/refund.ts",
        "src/fixtures",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [orderFixture, refundFixture, fixtureFolder, fileB, projectionFile, debtFile] =
      repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: orderFixture, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      fixtures: ["fixtures"],
      fixtureFiles: [orderFixture, refundFixture],
      tracked: [fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({
            hits: [],
            projection: "current",
            fileA: orderFixture,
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
      fixtures: [{ folder: fixtureFolder, files: 2 }],
      stale: [{ kind: "record", record: { placed: debt, reason: "file-fixture" } }],
    });
  });

  it("calls a record stale when generated holds its file and its check reads generated", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const cast = createCastSelection({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      selection: {
        ...createSelectsCast({ edition: firstEdition.value, castExpressions }),
        selected: [{ ...cast, binding: { ...cast.binding, conventions: ["generated"] } }],
      },
      generated: [{ files: [fileA], outsideParty: "openapi" }],
      tracked: [fileA, fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const extraRepoPaths = everyOk({
      entries: ["packages/web", "packages/web/a.ts"] as const,
      resolve: createRepoPath,
    });
    assert(extraRepoPaths.outcome === "ok");
    const [nested, nestedFile] = extraRepoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: nestedFile, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      nestedRepositories: [nested],
      tracked: [fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
          measured: [
            { check: "claimed-type#cast-expressions", file: fileB, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      "nested-repositories": [nested],
      stale: [{ kind: "record", record: { placed: debt, reason: "file-in-nested-repository" } }],
    });
  });

  it("calls a record unjudged for its file, not stale, when the engine measured other files but not its file", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileB, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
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
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile] = repoPaths.value;
    const castHit = createCastHit({ file: fileA });
    const castFinding = createCastFinding({ file: fileA });
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: selectsCast,
      touched: { measured: "yes", paths: new Set([fileA]) },
      records: { ...NO_RECORDS, records: [debt] },
      runs: [createEngineRun({ hits: [castHit], projection: "current", fileA, projectionFile })],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      forfeited: [debt],
      symptoms: [CLAIMED_TYPE_ADDRESS],
    });
  });

  it("carries what the records reading found: refused records, notes and the records carried from version 1", () => {
    const repoPaths = everyOk({
      entries: ["src/a.ts", "src/b.ts", "hone-records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const carried: PlacedRecord = {
      place: { file: debtFile, index: 3 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: WHOLE_SYMPTOM,
        file: fileB,
        holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
      },
    };
    const refused: RefusedRecord = {
      place: { file: debtFile, index: 1 },
      refusals: [{ kind: "carried-changed-since-base" }],
    };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      records: {
        records: [carried],
        refused: [refused],
        notes: [],
        base: { measured: "yes", placements: [] },
      },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      refused: [refused],
      stale: [{ kind: "record", record: { placed: carried, reason: "credited-nothing" } }],
      carried: [
        {
          place: { file: debtFile, index: 3 },
          lacks: [],
          standing: { judgement: "established" },
        },
      ],
    });
  });
});

describe("createNamedRunReport, what the run could not measure", () => {
  it("lists unmeasured forfeiture before unmeasured carryover and a missing engine projection", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone.eslint.mjs",
        "hone-records/debt/claimed-type.json",
        "hone-records/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile, debtFile, locationFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const debt = createDebtRecord({ file: fileB, index: 0, recordFile: debtFile });
    const location = createCarriedLocation({ file: fileA, index: 1, recordFile: locationFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      touched: { measured: "no", base: { state: "not-given" } },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: { state: "not-given" } },
        records: [debt, location],
      },
      runs: [createEngineRun({ hits: [], projection: "missing", fileA, projectionFile })],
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
          file: projectionFile,
        },
      ],
      stale: [
        { kind: "record", record: { placed: debt, reason: "credited-nothing" } },
        { kind: "record", record: { placed: location, reason: "credited-nothing" } },
      ],
      unjudged: [{ placed: location, cause: "base-not-measured" }],
      carried: [
        {
          place: { file: locationFile, index: 1 },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      ],
    });
  });

  it("lists a projection that differs from what project writes now as a projection problem", () => {
    const repoPaths = everyOk({ entries: RUN_PATHS, resolve: createRepoPath });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      runs: [createEngineRun({ hits: [], projection: "out-of-date", fileA, projectionFile })],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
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

  it("counts the debt records not checked for forfeiture when forfeiture is left elsewhere", () => {
    const repoPaths = everyOk({
      entries: ["src/a.ts", "src/b.ts", "hone-records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const debtA = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });
    const debtB = createDebtRecord({ file: fileB, index: 1, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      touched: { measured: "elsewhere" },
      records: { ...NO_RECORDS, records: [debtA, debtB] },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [
        { kind: "record", record: { placed: debtA, reason: "credited-nothing" } },
        { kind: "record", record: { placed: debtB, reason: "credited-nothing" } },
      ],
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 2 }],
    });
  });

  it("counts the debt records left to a later change, listing nothing unmeasured, when the base holds no settings file", () => {
    const repoPaths = everyOk({
      entries: ["src/a.ts", "src/b.ts", "hone-records/debt/claimed-type.json"] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, debtFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const debtA = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });
    const debtB = createDebtRecord({ file: fileB, index: 1, recordFile: debtFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      touched: { measured: "later-change" },
      records: { ...NO_RECORDS, records: [debtA, debtB] },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unmeasured: [],
      forfeited: [],
      stale: [
        { kind: "record", record: { placed: debtA, reason: "credited-nothing" } },
        { kind: "record", record: { placed: debtB, reason: "credited-nothing" } },
      ],
      assessment: [{ concern: "forfeiture", assessedBy: "later-change", debts: 2 }],
    });
  });

  it("counts the carried records left to another run when forfeiture is left elsewhere and no base was measured, listing each both unjudged for its base and stale", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone-records/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, locationFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const carried = createCarriedLocation({ file: fileA, index: 0, recordFile: locationFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      touched: { measured: "elsewhere" },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: { state: "not-given" } },
        records: [carried],
      },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [
        {
          kind: "record",
          record: {
            placed: carried,
            reason: "credited-nothing",
          },
        },
      ],
      unjudged: [
        {
          placed: carried,
          cause: "base-not-measured",
        },
      ],
      assessment: [
        { concern: "forfeiture", assessedBy: "elsewhere", debts: 0 },
        { concern: "carried-standing", assessedBy: "elsewhere", carried: 1 },
      ],
      carried: [
        {
          place: { file: locationFile, index: 0 },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      ],
    });
  });

  it("lists import-unmeasured and leaves nothing to another run when forfeiture is left elsewhere but the base was given and cannot be read", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone-records/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, locationFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const gitFailed = {
      state: "git-failed",
      revision: "origin/main",
      gitMessage: "fatal: bad object",
    } as const;
    const carried = createCarriedLocation({ file: fileA, index: 0, recordFile: locationFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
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
      stale: [{ kind: "record", record: { placed: carried, reason: "credited-nothing" } }],
      unjudged: [{ placed: carried, cause: "base-not-measured" }],
      carried: [
        {
          place: { file: locationFile, index: 0 },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      ],
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 0 }],
    });
  });

  it("counts no carried records left to another run when forfeiture is left elsewhere but the base was measured", () => {
    const repoPaths = everyOk({
      entries: [
        "src/a.ts",
        "src/b.ts",
        "hone-records/authorised-locations/claimed-type.json",
      ] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, locationFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const carried = createCarriedLocation({ file: fileA, index: 0, recordFile: locationFile });

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      touched: { measured: "elsewhere" },
      records: { ...NO_RECORDS, records: [carried] },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [{ kind: "record", record: { placed: carried, reason: "credited-nothing" } }],
      unjudged: [{ placed: carried, cause: "base-not-measured" }],
      carried: [
        {
          place: { file: locationFile, index: 0 },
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
    const repoPaths = everyOk({
      entries: ["src/a.ts", "src/b.ts", "dist"] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, distFolder] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const { runRequest, castCheck, clockCheck, testBodyCheck } = fixtures;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const cast = { name: "cast-expressions", symptom: CLAIMED_TYPE_ADDRESS };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      selection: {
        ...createSelectsCast({ edition: firstEdition.value, castExpressions }),
        selected: [
          {
            ...createCastSelection({ edition: firstEdition.value, castExpressions }),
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
            check: clockCheck,
            choice: { state: "not-adopted" },
          },
        ],
        notRun: [
          {
            address: { ruleSet: TOOL_RULE_SET, check: "branch-in-a-test#test-body" },
            check: testBodyCheck,
            choice: { state: "not-run" },
          },
        ],
      },
      excluded: [distFolder],
      notes: [{ kind: "declared-not-read", key: "layers" }],
      available: [{ ...castCheck, name: "syntax" }],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      excluded: ["dist"],
      "not-adopted": [{ name: "clock-sources", symptom: clockCheck.symptom }],
      "not-run": [{ name: "test-body", symptom: testBodyCheck.symptom }],
      editions: [{ check: cast, engine: ESLINT_ENGINE, edition: "1", latest: "2" }],
      available: [{ name: "syntax", symptom: CLAIMED_TYPE_ADDRESS }],
      "settings-notes": [{ kind: "declared-not-read", key: "layers" }],
    });
  });

  it("reports each misnamed rule id the runs found", () => {
    const repoPaths = everyOk({ entries: RUN_PATHS, resolve: createRepoPath });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB, projectionFile] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const misnamed: MisnamedRuleId = {
      kind: "version-1-id",
      ruleId: "hone/no-class-authoring",
      file: fileA,
      line: 2,
      text: "// eslint-disable-next-line hone/no-class-authoring",
      replacedBy: ["hone/authored-class-or-this#class-keyword"],
    };

    const report = createNamedRunReport({
      ...runRequest,
      tracked: [fileA, fileB],
      runs: [
        {
          ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
          misnamedRuleIds: [misnamed],
        },
      ],
    });

    expect(report).toEqual({ ...EMPTY_REPORT, misnamed: [misnamed] });
  });
});

it("reports unavailable landing records in the no-new-findings assessment", () => {
  const repoPaths = everyOk({
    entries: ["src/a.ts", "src/b.ts"] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, fileB] = repoPaths.value;
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");

  const request: RunReportRequest = {
    ...runRequest,
    tracked: [fileA, fileB],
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
    baselined: [],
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
        entry: { reason: "A cast at the handoff" },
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
  readonly castExpressions: ClauseAddress;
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
  const repoPaths = everyOk({
    entries: [
      "src/a.ts",
      "hone.eslint.mjs",
      "hone-records/authorised-locations/claimed-type.json",
    ] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, projectionFile, locationFile] = repoPaths.value;
  const castLocationInA = createCastLocationInA({ fileA, locationFile });
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    runRequest,
    castExpressions,
    fileA,
    projectionFile,
  });

  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [castLocationInA] },
  };

  const castFinding = createCastFinding({ file: fileA });

  const report = createNamedRunReport(request);

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    answered: [{ finding: castFinding, by: [castLocationInA] }],
    baselined: [],
    carried: [{ place: castLocationInA.place, lacks: [], standing: { judgement: "established" } }],
    checkTotals: [{ check: CAST_HIT.check, landing: 0, observed: 1, files: [fileA] }],
    debtComparison: {
      revision: landingCommit.value,
      issues: [
        { kind: "increased", check: CAST_HIT.check, files: [fileA], ceiling: 0, observed: 1 },
      ],
    },
  });
});

it("leaves out of the totals a finding answered by a landing location", () => {
  const repoPaths = everyOk({
    entries: [
      "src/a.ts",
      "hone.eslint.mjs",
      "hone-records/authorised-locations/claimed-type.json",
    ] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, projectionFile, locationFile] = repoPaths.value;
  const castLocationInA = createCastLocationInA({ fileA, locationFile });
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    runRequest,
    castExpressions,
    fileA,
    projectionFile,
  });

  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA]),
      landingRevision: landingCommit.value,
    },
    records: {
      ...NO_RECORDS,
      records: [castLocationInA],
      base: { measured: "yes", placements: [castLocationInA] },
    },
  };

  const castFinding = createCastFinding({ file: fileA });

  const report = createNamedRunReport(request);

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    answered: [{ finding: castFinding, by: [castLocationInA] }],
    baselined: [],
    carried: [{ place: castLocationInA.place, lacks: [], standing: { judgement: "established" } }],
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [] },
  });
});

it.each<{ readonly touched: TouchedSet; readonly standing: OverrideStanding }>([
  { touched: { measured: "yes", paths: new Set() }, standing: { standing: "applied" } },
  {
    touched: { measured: "no", base: { state: "not-given" } },
    standing: { standing: "applied" },
  },
  { touched: { measured: "elsewhere" }, standing: { standing: "left-to-another-run" } },
  { touched: { measured: "later-change" }, standing: { standing: "left-to-a-later-change" } },
])(
  "lists each check whose forfeiture overrides the repository's as $standing.standing when the touched set is measured $touched.measured",
  ({ touched, standing }) => {
    const repoPaths = everyOk({
      entries: ["src/a.ts", "src/b.ts"] as const,
      resolve: createRepoPath,
    });
    assert(repoPaths.outcome === "ok");
    const [fileA, fileB] = repoPaths.value;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const request: RunReportRequest = {
      ...runRequest,
      tracked: [fileA, fileB],
      touched,
      selection: {
        ...createSelectsCast({ edition: firstEdition.value, castExpressions }),
        selected: [
          {
            ...createCastSelection({ edition: firstEdition.value, castExpressions }),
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
  const repoPaths = everyOk({
    entries: ["src/a.ts", "src/b.ts"] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, fileB] = repoPaths.value;
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({
    clockSources,
    testBodyLogic,
    castExpressions,
  });
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const request: RunReportRequest = {
    ...runRequest,
    tracked: [fileA, fileB],
    touched: { measured: "elsewhere" },
    selection: {
      ...createSelectsCast({ edition: firstEdition.value, castExpressions }),
      selected: [
        {
          ...createCastSelection({ edition: firstEdition.value, castExpressions }),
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

it.each<{
  readonly holding: string;
  readonly counted: CountedChecks;
  readonly createExpected: (built: {
    readonly debtInA: PlacedRecord;
    readonly castFinding: CheckFinding;
    readonly fileA: RepoPath;
  }) => Partial<Extract<RunReport, { readonly judged: "counted-debt" }>>;
}>([
  {
    holding: "pays on touch",
    counted: PAYING_CAST,
    createExpected: ({ debtInA, castFinding }) => ({
      forfeited: [debtInA],
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      symptoms: [CLAIMED_TYPE_ADDRESS],
    }),
  },
  {
    holding: "is held to its count",
    counted: COUNTED_CAST,
    createExpected: ({ debtInA, castFinding, fileA }) => ({
      answered: [{ finding: castFinding, by: [debtInA] }],
      checkTotals: [{ check: CAST_HIT.check, landing: 0, observed: 1, files: [fileA] }],
      debtComparison: {
        revision: "5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0",
        issues: [
          {
            kind: "whole-symptom",
            symptom: "claimed-type",
            file: fileA,
            held: "on-a-touched-file",
          },
          { kind: "increased", check: CAST_HIT.check, ceiling: 0, observed: 1, files: [fileA] },
        ],
      },
      debtCounts: [
        {
          place: debtInA.place,
          debt: {
            kind: "debt",
            symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
            reach: { reaches: "whole-symptom" },
            file: fileA,
            holding: { held: "stated" },
          },
          answered: 1,
          checks: [{ check: CAST_HIT.check, answered: 1 }],
        },
      ],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
    }),
  },
])("forfeits a touched file's debt only when its check $holding", ({ counted, createExpected }) => {
  const repoPaths = everyOk({
    entries: ["src/a.ts", "hone.eslint.mjs", "hone-records/debt/claimed-type.json"] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, projectionFile, debtFile] = repoPaths.value;
  const castFinding = createCastFinding({ file: fileA });
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    runRequest,
    castExpressions,
    fileA,
    projectionFile,
  });
  const debtInA = createDebtRecord({ file: fileA, index: 0, recordFile: debtFile });
  const expected = createExpected({ debtInA, castFinding, fileA });
  const request: RunReportRequest = {
    ...countedCastInA,
    answer: createCountedChecksAnswerer({ counted }),
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA]),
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
    baselined: [],
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [] },
    ...expected,
  });
});

it("leaves a check that pays on touch out of the count comparison", () => {
  const repoPaths = everyOk({
    entries: [
      "src/a.ts",
      "hone.eslint.mjs",
      "hone-records/authorised-locations/claimed-type.json",
    ] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, projectionFile, locationFile] = repoPaths.value;
  const castLocationInA = createCastLocationInA({ fileA, locationFile });
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    runRequest,
    castExpressions,
    fileA,
    projectionFile,
  });
  const request: RunReportRequest = {
    ...countedCastInA,
    answer: createCountedChecksAnswerer({ counted: PAYING_CAST }),
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [castLocationInA] },
  };

  const castFinding = createCastFinding({ file: fileA });

  const report = createNamedRunReport(request);

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    answered: [{ finding: castFinding, by: [castLocationInA] }],
    baselined: [],
    carried: [{ place: castLocationInA.place, lacks: [], standing: { judgement: "established" } }],
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [] },
  });
});

it("refuses unmeasured files in the engine's verified scope", () => {
  const repoPaths = everyOk({
    entries: [
      "src/a.ts",
      "src/b.ts",
      "hone.eslint.mjs",
      "tsconfig.json",
      "hone.eslint.d.mts",
    ] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, fileB, projectionFile, config, output] = repoPaths.value;
  const castHit = createCastHit({ file: fileA });
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
  const run: NamedEngineRun = {
    ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
    coverage: {
      kind: "scoped",
      candidateFiles: [fileA, fileB, config, output],
      inapplicable: [{ check: CAST_HIT.check, file: fileB, ruleSet: TOOL_RULE_SET }],
    },
    measured: [castHit],
    comparedOutputs: [output],
  };
  const request: RunReportRequest = {
    ...runRequest,
    answer: answerCountedFindings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingCommit.value,
    },
    changed: new Set([fileA, fileB, config, output]),
    tracked: [fileA, fileB, config, output],
    selection: selectsCast,
  };

  const report = createNamedRunReport({ ...request, runs: [run] });

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    baselined: [],
    checkTotals: [],
    debtComparison: {
      revision: landingCommit.value,
      issues: [{ kind: "unmeasured", check: CAST_HIT.check, file: config }],
    },
  });
});

it("refuses a stale projection in the engine's verified scope", () => {
  const repoPaths = everyOk({
    entries: ["src/a.ts", "src/b.ts", "hone.eslint.mjs"] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, fileB, projectionFile] = repoPaths.value;
  const castHit = createCastHit({ file: fileA });
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
  const run: NamedEngineRun = {
    ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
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
    baselined: [],
    "projection-problems": [
      { scope: "projection", engine: ESLINT_ENGINE, state: "out-of-date", file: projectionFile },
    ],
    checkTotals: [],
    debtComparison: { revision: landingCommit.value, issues: [{ kind: "projection-unmeasured" }] },
  });
});

it("refuses a counted report when a child run did not report candidate scope", () => {
  const repoPaths = everyOk({
    entries: ["src/a.ts", "hone.eslint.mjs"] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, projectionFile] = repoPaths.value;
  const castHit = createCastHit({ file: fileA });
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });

  const report = createNamedRunReport({
    ...runRequest,
    answer: answerCountedFindings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingCommit.value,
    },
    tracked: [fileA],
    selection: selectsCast,
    runs: [
      {
        ...createEngineRun({ hits: [], projection: "current", fileA, projectionFile }),
        coverage: { kind: "scope-unavailable" },
        measured: [castHit],
      },
    ],
  });

  expect(report).toEqual({
    ...EMPTY_REPORT,
    judged: "counted-debt",
    baselined: [],
    checkTotals: [],
    debtComparison: {
      revision: landingCommit.value,
      issues: [{ kind: "coverage-unavailable", engines: [ESLINT] }],
    },
  });
});

it("hands the landing's file-wide directives to the comparison, which baselines the pair and leaves it out of the totals", () => {
  const repoPaths = everyOk({
    entries: [
      "src/a.ts",
      "hone.eslint.mjs",
      "hone-records/authorised-locations/claimed-type.json",
    ] as const,
    resolve: createRepoPath,
  });
  assert(repoPaths.outcome === "ok");
  const [fileA, projectionFile, locationFile] = repoPaths.value;
  const castLocationInA = createCastLocationInA({ fileA, locationFile });
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    runRequest,
    castExpressions,
    fileA,
    projectionFile,
  });
  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [castLocationInA] },
    landing: [
      { check: CAST_HIT.check, file: fileA, ruleSet: CAST_HIT.ruleSet, landing: "file-wide" },
    ],
  };

  const report = createNamedRunReport(request);
  assert(report.judged === "counted-debt", "the report compares counts");

  expect({
    checkTotals: report.checkTotals,
    baselined: report.baselined,
    debtComparison: report.debtComparison,
  }).toEqual({
    checkTotals: [],
    baselined: [{ check: CAST_HIT.check, file: fileA }],
    debtComparison: { revision: landingCommit.value, issues: [] },
  });
});

describe("mapSettingsToReportSettings", () => {
  it("hands the report the selection, its excluded paths, the fixture folders, generated, the notes and the available checks", () => {
    const dist = createRepoPath("dist");
    assert(dist.outcome === "ok");
    const generated = [{ files: ["src/generated"], outsideParty: "openapi" }];
    const notes = [{ kind: "declared-not-read", key: "layers" }] as const;
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { clockCheck } = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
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
      conventions: { ...DEFAULT_CONVENTIONS, generated, fixtures: ["testdata"] },
      notes,
      available: [clockCheck],
      selection,
    };

    const reportSettings = mapSettingsToReportSettings({ settings });

    expect(reportSettings).toEqual({
      selection,
      excluded: [dist.value],
      fixtures: ["testdata"],
      generated,
      notes,
      available: [clockCheck],
    });
  });
});

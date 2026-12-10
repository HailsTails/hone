import { assert, describe, expect, it } from "vitest";

import { createCheckEngines } from "../../domain/language-layer/rule-content.ts";
import type {
  Case,
  Check,
  Engine,
  Principle,
  Recipe,
  RecordKind,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../domain/language-layer/symptom-catalogue.ts";
import {
  answerCountedFindings,
  answerFindings,
  type FindingAssessment,
} from "../../domain/records/answering/answering.ts";
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import type {
  Debt,
  PlacedRecord,
  RecordsReading,
  RefusedRecord,
  SymptomReach,
} from "../../domain/records/hone-records/hone-record.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { clauseIdOf } from "../../domain/rule-set/clause-id-of.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { disciplineIdOf } from "../../domain/rule-set/discipline-id-of.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import { ruleSetNameOf } from "../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { BoundCheckHit, BoundCheckException } from "../../domain/runner/check-observations.ts";
import type { ChecksSliceProblem, MisnamedRuleId } from "../../domain/runner/checks-run-report.ts";
import type { NamedEngineProjection, NamedEngineRun } from "../ports/engine/engine-run.ts";
import { type RunReportRequest, namedRunReportOf } from "./run-report-of.ts";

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
  recordKinds: [AUTHORISED_LOCATION, DEBT],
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

const FILE_A = "src/a.ts";

const FILE_B = "src/b.ts";

const DEBT_FILE = "hone-records/debt/claimed-type.json";

const PROJECTION_FILE = "hone.eslint.mjs";

const CAST_HIT = {
  ruleSet: "hone",
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
  check: "claimed-type#cast-expressions",
} satisfies Omit<BoundCheckHit, "file">;

const createCastFinding = (hit: BoundCheckHit) => ({
  ...hit,
  mechanism: ESLINT,
  ruleSet: TOOL_RULE_SET,
});

type ProjectionKind = "none" | "current" | "out-of-date" | "missing" | "not-included";

const createProjections = (file: RepoPath) =>
  ({
    none: { projection: "none" },
    current: { projection: "current-with-file", projectionFile: file },
    "out-of-date": { projection: "out-of-date", projectionFile: file },
    missing: { projection: "missing", projectionFile: file },
    "not-included": {
      projection: "not-included",
      projectionFile: file,
      recovery: { kind: "include-projection" },
    },
  }) satisfies Record<ProjectionKind, NamedEngineProjection>;

const createEslintRun = (request: {
  readonly hits: readonly BoundCheckHit[];
  readonly projection: ProjectionKind;
  readonly candidate: RepoPath;
  readonly projectionFile: RepoPath;
}): NamedEngineRun => ({
  mechanism: ESLINT,
  hits: request.hits,
  nativeExceptions: [],
  coverableKinds: ["config-override", "inline-disable"],
  ...createProjections(request.projectionFile)[request.projection],
  coverage: { kind: "scoped", candidateFiles: [request.candidate], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: request.hits,
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const createDebt = (request: {
  readonly file: Debt["file"];
  readonly index: number;
  readonly recordsFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.recordsFile, index: request.index },
  record: {
    kind: "debt",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    reach: WHOLE_SYMPTOM,
    file: request.file,
    holding: { held: "stated" },
  },
});

const createCastSelection = (edition: Edition) =>
  ({
    address: { ruleSet: TOOL_RULE_SET, check: "claimed-type#cast-expressions" },
    check: CAST_CHECK,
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
      edition,
    },
    editions: { declared: [edition], default: edition, latest: edition },
  }) satisfies RunReportRequest["selection"]["selected"][number];

const createSelectsCast = (edition: Edition): RunReportRequest["selection"] => ({
  selected: [createCastSelection(edition)],
  notAdopted: [],
  notRun: [],
  excluded: [],
  eslintConfigRoots: [],
});

const LOCATION_FILE = "hone-records/authorised-locations/claimed-type.json";

const createCarriedLocation = (request: {
  readonly file: Debt["file"];
  readonly index: number;
  readonly locationsFile: RepoPath;
}): PlacedRecord => ({
  place: { file: request.locationsFile, index: request.index },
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

const REQUEST = {
  answer: answerFindings,
  available: [],
  catalogue: REPORT_CATALOGUE,
  selection: { selected: [], notAdopted: [], notRun: [], excluded: [], eslintConfigRoots: [] },
  excluded: [],
  generated: [],
  notes: [],
  records: NO_RECORDS,
  touched: MEASURED_NOTHING_TOUCHED,
  changed: new Set(),
  renamed: new Map(),
  runs: [],
  landing: [],
  nestedRepositories: [],
  unmatchedExcludes: [],
  content: createCheckEngines({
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
} satisfies Omit<RunReportRequest, "tracked">;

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

describe("namedRunReportOf, findings and records", () => {
  it.each(["not-included", "current", "out-of-date"] as const)(
    "names the nested folder once when the %s projection measured nothing",
    (projection) => {
      const paths = everyOk({
        entries: [FILE_A, FILE_B, PROJECTION_FILE, "packages/web"] as const,
        resolve: createRepoPath,
      });
      assert(paths.outcome === "ok");
      const [fileA, fileB, projectionFile, nested] = paths.value;

      const report = namedRunReportOf({
        ...REQUEST,
        tracked: [fileA, fileB],
        runs: [
          {
            ...createEslintRun({ hits: [], projection, candidate: fileA, projectionFile }),
            nestedConfigurations: [nested],
          },
        ],
      });

      expect(report).toMatchObject({
        unmeasured: [
          {
            kind: "engine-not-run",
            engine: { name: ESLINT },
            projection: "not-included",
            file: "hone.eslint.mjs",
            nestedConfigurations: [nested],
            recovery: { kind: "include-projection" },
          },
        ],
        assessment: [],
      });
    },
  );

  it("keeps a nested projection gap as a partial assessment beside parent findings", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, "packages/web"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, nested] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const castFinding = createCastFinding(castHit);
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      runs: [
        {
          ...createEslintRun({
            hits: [castHit],
            projection: "current",
            candidate: fileA,
            projectionFile,
          }),
          measured: [{ check: CAST_HIT.check, file: fileA }],
          nestedConfigurations: [nested],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      symptoms: [CLAIMED_TYPE],
      assessment: [{ concern: "nested-projection", engine: { name: ESLINT }, folders: [nested] }],
    });
  });

  it("reports a finding no record answers, naming its mechanism, with the note of its symptom", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const castFinding = createCastFinding(castHit);
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      runs: [
        createEslintRun({
          hits: [castHit],
          projection: "current",
          candidate: fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      symptoms: [CLAIMED_TYPE],
    });
  });

  it("lists a symptom once when findings of its check fall in several files", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const secondHit: BoundCheckHit = { ...CAST_HIT, file: fileB };

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      runs: [
        createEslintRun({
          hits: [castHit, secondHit],
          projection: "current",
          candidate: fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toMatchObject({ symptoms: [CLAIMED_TYPE] });
  });

  it("lists Hone's symptom and a team's same-named symptom apart when both checks find", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const castSelection = createCastSelection(firstEdition.value);
    const acme = { name: ruleSetNameOf("acme") };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const teamCastCheck: Check = {
      ...CAST_CHECK,
      symptom: { ruleSet: acme, name: "claimed-type" },
      clause: { ...CAST_EXPRESSIONS, ruleSet: acme },
    };
    const selection: RunReportRequest["selection"] = {
      ...selectsCast,
      selected: [
        castSelection,
        {
          ...castSelection,
          address: { ruleSet: acme, check: "claimed-type#cast-expressions" },
          check: teamCastCheck,
          binding: {
            ...castSelection.binding,
            ruleSet: acme,
            engine: ESLINT,
            checkOptions: { kind: "piece" },
          },
        },
      ],
    };
    const teamHit: BoundCheckHit = { ...CAST_HIT, ruleSet: acme, file: fileB };

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection,
      catalogue: {
        ...REPORT_CATALOGUE,
        symptoms: [CLAIMED_TYPE, teamClaimedType],
        checks: [CAST_CHECK, teamCastCheck],
      },
      content: createCheckEngines({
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
        createEslintRun({
          hits: [castHit, teamHit],
          projection: "current",
          candidate: fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toMatchObject({ symptoms: [CLAIMED_TYPE, teamClaimedType] });
  });

  it("keeps the selected team owner when Hone declares the same local check", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const castFinding = createCastFinding(castHit);
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const castSelection = createCastSelection(firstEdition.value);
    const acme = { name: ruleSetNameOf("acme") };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const teamCastCheck: Check = {
      ...CAST_CHECK,
      symptom: { ruleSet: acme, name: "claimed-type" },
      clause: { ...CAST_EXPRESSIONS, ruleSet: acme },
    };
    const selection: RunReportRequest["selection"] = {
      ...selectsCast,
      selected: [
        {
          ...castSelection,
          address: { ruleSet: acme, check: "claimed-type#cast-expressions" },
          check: teamCastCheck,
          binding: {
            ...castSelection.binding,
            ruleSet: acme,
            engine: ESLINT,
            checkOptions: { kind: "piece" },
          },
        },
      ],
    };

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection,
      catalogue: {
        ...REPORT_CATALOGUE,
        symptoms: [CLAIMED_TYPE, teamClaimedType],
        checks: [CAST_CHECK, teamCastCheck],
      },
      content: createCheckEngines({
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
        createEslintRun({
          hits: [{ ...castHit, ruleSet: acme }],
          projection: "current",
          candidate: fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toMatchObject({
      findings: [{ ...castFinding, ruleSet: acme }],
      symptoms: [teamClaimedType],
    });
  });

  it("reports a Walker finding with the named check’s catalogue symptom", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const clockHit: BoundCheckHit = {
      ruleSet: "hone",
      check: "date-used-directly#clock-sources",
      file: fileA,
      anchor: { line: 2, column: 0 },
      snippet: "startedAt",
    };

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: {
        ...selectsCast,
        selected: [
          {
            address: { ruleSet: TOOL_RULE_SET, check: "date-used-directly#clock-sources" },
            check: CLOCK_CHECK,
            exceptions: "allowed",
            binding: {
              address: "date-used-directly#clock-sources",
              ruleSet: TOOL_RULE_SET,
              engine: AUDIT,
              anchor: { kind: "file" },
              pieceRoot: "/install/pieces",
              settings: {},
              checkSettings: {},
              edition: firstEdition.value,
            },
            editions: {
              declared: [firstEdition.value],
              default: firstEdition.value,
              latest: firstEdition.value,
            },
          },
        ],
      },
      runs: [
        {
          ...createEslintRun({
            hits: [clockHit],
            projection: "current",
            candidate: fileA,
            projectionFile,
          }),
          mechanism: AUDIT,
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [{ ...clockHit, mechanism: AUDIT, ruleSet: TOOL_RULE_SET }],
      debtFindingCounts: createFindingCounts({ findings: [clockHit] }),
      symptoms: [DATE_USED_DIRECTLY],
    });
  });

  it("reports a finding a record answers as answered, the record as not stale, and the findings the debt answers as its count", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const castFinding = createCastFinding(castHit);
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileA, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        createEslintRun({
          hits: [castHit],
          projection: "current",
          candidate: fileA,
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
          inlineExceptions: 0,
          checks: [{ check: "claimed-type#cast-expressions", answered: 1, inlineExceptions: 0 }],
        },
      ],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
    });
  });

  it("reports an inline disable a record holds as held by that record, and the record as not stale but unjudged for its base", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, locationsFile] = paths.value;
    const location = createCarriedLocation({ file: fileA, index: 0, locationsFile });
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

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      records: { ...NO_RECORDS, records: [location] },
      runs: [
        {
          ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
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
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE, "dist", "coverage"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile, dist, coverage] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const castFinding = createCastFinding(castHit);
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileB, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      unmatchedExcludes: [dist, coverage],
      runs: [
        {
          ...createEslintRun({
            hits: [castHit],
            projection: "current",
            candidate: fileA,
            projectionFile,
          }),
          measured: [
            { check: CAST_HIT.check, file: fileA },
            { check: CAST_HIT.check, file: fileB },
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
        { kind: "exclude", exclude: "dist" },
        { kind: "exclude", exclude: "coverage" },
      ],
      symptoms: [CLAIMED_TYPE],
    });
  });

  it("reports each authorised location whose binding lacks a specific its findings report as stale, after the exclude entries", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, LOCATION_FILE, "dist"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, locationsFile, dist] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const castFinding = createCastFinding(castHit);
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const location = createCarriedLocation({ file: fileA, index: 0, locationsFile });
    const answer: FindingAssessment = () => ({
      judged: "touched-debt",
      unmeasured: [],
      findings: [castFinding],
      answered: [],
      held: [],
      stale: [],
      lacking: [{ placed: location, lacking: ["target-type"] }],
      unjudged: [],
      forfeited: [],
      paid: [],
      unrecorded: [],
      debtCounts: [],
      debtFindingCounts: createFindingCounts({ findings: [] }),
      heldExceptionCounts: createFindingCounts({ findings: [] }),
    });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      answer,
      selection: selectsCast,
      unmatchedExcludes: [dist],
      runs: [
        createEslintRun({
          hits: [castHit],
          projection: "current",
          candidate: fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toMatchObject({
      stale: [
        { kind: "exclude", exclude: "dist" },
        { kind: "lacking-binding", lacking: { placed: location, lacking: ["target-type"] } },
      ],
    });
  });

  it("reports a record that answers nothing as stale", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const castFinding = createCastFinding(castHit);
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileB, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEslintRun({
            hits: [castHit],
            projection: "current",
            candidate: fileA,
            projectionFile,
          }),
          measured: [
            { check: CAST_HIT.check, file: fileA },
            { check: CAST_HIT.check, file: fileB },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      stale: [{ kind: "record", record: { placed: debt, reason: "credited-nothing" } }],
      symptoms: [CLAIMED_TYPE],
    });
  });

  it("calls a record unjudged for its file, not stale, when the engine measuring its check was not in effect, since nothing was measured", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileA, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        createEslintRun({
          hits: [],
          projection: "not-included",
          candidate: fileA,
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
          file: "hone.eslint.mjs",
          nestedConfigurations: [],
          recovery: { kind: "include-projection" },
        },
      ],
    });
  });

  it("calls a record unjudged for its file, not stale, when a package slice is missing and the engine measured no file under a current root projection, and says the engine measured nothing", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE, "packages/a/hone.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile, missingFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileA, index: 0, recordsFile });
    const missingSlice: ChecksSliceProblem = {
      file: missingFile,
      state: "missing",
    };

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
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
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileA, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        createEslintRun({ hits: [], projection: "out-of-date", candidate: fileA, projectionFile }),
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
          file: "hone.eslint.mjs",
        },
      ],
    });
  });

  it("calls a record stale once the engine measured its check at its file and nothing credited it", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileB, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
          measured: [{ check: "claimed-type#cast-expressions", file: fileB }],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [{ kind: "record", record: { placed: debt, reason: "credited-nothing" } }],
    });
  });

  it("calls a record stale when its file is no longer in the tree, since no run can measure a file that is gone", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileA, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      selection: selectsCast,
      tracked: [fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
          measured: [{ check: "claimed-type#cast-expressions", file: fileB }],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [{ kind: "record", record: { placed: debt, reason: "file-gone" } }],
    });
  });

  it("calls a record stale when the settings exclude its file, which is still in the repository but out of what is checked", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileA, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      selection: selectsCast,
      excluded: [fileA],
      tracked: [fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
          measured: [{ check: "claimed-type#cast-expressions", file: fileB }],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      excluded: [fileA],
      stale: [{ kind: "record", record: { placed: debt, reason: "file-excluded" } }],
    });
  });

  it("calls a record stale when generated holds its file and its check reads generated", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const cast = createCastSelection(firstEdition.value);
    const debt = createDebt({ file: fileA, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      selection: {
        ...createSelectsCast(firstEdition.value),
        selected: [{ ...cast, binding: { ...cast.binding, conventions: ["generated"] } }],
      },
      generated: [{ files: [fileA], outsideParty: "openapi" }],
      tracked: [fileA, fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
          measured: [{ check: "claimed-type#cast-expressions", file: fileB }],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [{ kind: "record", record: { placed: debt, reason: "file-generated" } }],
    });
  });

  it("names a folder with its own hone.config.json and calls a record on a file there stale, for that folder's own check to judge", () => {
    const paths = everyOk({
      entries: [
        FILE_A,
        FILE_B,
        PROJECTION_FILE,
        DEBT_FILE,
        "packages/web/a.ts",
        "packages/web",
      ] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile, webFile, nested] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: webFile, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      selection: selectsCast,
      nestedRepositories: [nested],
      tracked: [fileB],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
          measured: [{ check: "claimed-type#cast-expressions", file: fileB }],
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
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileB, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
          measured: [{ check: "claimed-type#cast-expressions", file: fileA }],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      unjudged: [{ placed: debt, cause: "file-not-measured" }],
    });
  });

  it("reports debt on a file the change touched as forfeited, and the finding it held as unanswered", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile] = paths.value;
    const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
    const castFinding = createCastFinding(castHit);
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const debt = createDebt({ file: fileA, index: 0, recordsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: selectsCast,
      touched: { measured: "yes", paths: new Set([fileA]) },
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        createEslintRun({
          hits: [castHit],
          projection: "current",
          candidate: fileA,
          projectionFile,
        }),
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [castFinding],
      debtFindingCounts: createFindingCounts({ findings: [castFinding] }),
      forfeited: [debt],
      symptoms: [CLAIMED_TYPE],
    });
  });

  it("carries what the records reading found: refused records, notes and the records carried from version 1", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, recordsFile] = paths.value;
    const carried: PlacedRecord = {
      place: { file: recordsFile, index: 3 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: WHOLE_SYMPTOM,
        file: fileB,
        holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
      },
    };
    const refused: RefusedRecord = {
      place: { file: recordsFile, index: 1 },
      refusals: [{ kind: "carried-changed-since-base" }],
    };

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      records: {
        records: [carried],
        refused: [refused],
        notes: [],
        base: { measured: "yes", placements: [] },
      },
    });

    expect(report).toMatchObject({
      refused: [refused],
      carried: [
        {
          place: { file: DEBT_FILE, index: 3 },
          lacks: [],
          standing: { judgement: "established" },
        },
      ],
    });
  });
});

describe("namedRunReportOf, what the run could not measure", () => {
  it("lists unmeasured forfeiture before unmeasured carryover and a missing engine projection", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE, DEBT_FILE, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile, recordsFile, locationsFile] = paths.value;

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      touched: { measured: "no", base: { state: "not-given" } },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: { state: "not-given" } },
        records: [
          createDebt({ file: fileB, index: 0, recordsFile }),
          createCarriedLocation({ file: fileA, index: 1, locationsFile }),
        ],
      },
      runs: [
        createEslintRun({ hits: [], projection: "missing", candidate: fileA, projectionFile }),
      ],
    });

    expect(report).toMatchObject({
      unmeasured: [
        { kind: "forfeiture-unmeasured", base: { state: "not-given" } },
        { kind: "import-unmeasured", base: { state: "not-given" } },
        {
          kind: "engine-not-run",
          engine: ESLINT_ENGINE,
          projection: "missing",
          file: "hone.eslint.mjs",
        },
      ],
    });
  });

  it("lists a projection that differs from what project writes now as a projection problem", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile] = paths.value;

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      runs: [
        createEslintRun({ hits: [], projection: "out-of-date", candidate: fileA, projectionFile }),
      ],
    });

    expect(report).toMatchObject({
      "projection-problems": [
        {
          scope: "projection",
          engine: ESLINT_ENGINE,
          state: "out-of-date",
          file: "hone.eslint.mjs",
        },
      ],
    });
  });

  it("counts the debt records not checked for forfeiture when forfeiture is left elsewhere", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, recordsFile] = paths.value;

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      touched: { measured: "elsewhere" },
      records: {
        ...NO_RECORDS,
        records: [
          createDebt({ file: fileA, index: 0, recordsFile }),
          createDebt({ file: fileB, index: 1, recordsFile }),
        ],
      },
    });

    expect(report).toMatchObject({
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 2 }],
    });
  });

  it("counts the debt records left to a later change, listing nothing unmeasured, when the base holds no settings file", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, DEBT_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, recordsFile] = paths.value;

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      touched: { measured: "later-change" },
      records: {
        ...NO_RECORDS,
        records: [
          createDebt({ file: fileA, index: 0, recordsFile }),
          createDebt({ file: fileB, index: 1, recordsFile }),
        ],
      },
    });

    expect(report).toMatchObject({
      unmeasured: [],
      forfeited: [],
      assessment: [{ concern: "forfeiture", assessedBy: "later-change", debts: 2 }],
    });
  });

  it("counts the carried records left to another run when forfeiture is left elsewhere and no base was measured, listing each both unjudged for its base and stale", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, locationsFile] = paths.value;
    const location = createCarriedLocation({ file: fileA, index: 0, locationsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      touched: { measured: "elsewhere" },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: { state: "not-given" } },
        records: [location],
      },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [
        {
          kind: "record",
          record: {
            placed: location,
            reason: "credited-nothing",
          },
        },
      ],
      unjudged: [
        { placed: location, cause: "base-not-measured" },
      ],
      assessment: [
        { concern: "forfeiture", assessedBy: "elsewhere", debts: 0 },
        { concern: "carried-standing", assessedBy: "elsewhere", carried: 1 },
      ],
      carried: [
        {
          place: { file: LOCATION_FILE, index: 0 },
          lacks: [],
          standing: { judgement: "unjudged", cause: "base-not-measured" },
        },
      ],
    });
  });

  it("lists import-unmeasured and leaves nothing to another run when forfeiture is left elsewhere but the base was given and cannot be read", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, locationsFile] = paths.value;
    const gitFailed = {
      state: "git-failed",
      revision: "origin/main",
      gitMessage: "fatal: bad object",
    } as const;

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      touched: { measured: "elsewhere" },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: gitFailed },
        records: [createCarriedLocation({ file: fileA, index: 0, locationsFile })],
      },
    });

    expect(report).toMatchObject({
      unmeasured: [{ kind: "import-unmeasured", base: gitFailed }],
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 0 }],
    });
  });

  it("counts no carried records left to another run when forfeiture is left elsewhere but the base was measured", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, LOCATION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, locationsFile] = paths.value;
    const location = createCarriedLocation({ file: fileA, index: 0, locationsFile });

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      touched: { measured: "elsewhere" },
      records: { ...NO_RECORDS, records: [location] },
    });

    expect(report).toMatchObject({
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 0 }],
    });
  });
});

describe("namedRunReportOf, the selection and the settings", () => {
  it("lists the named choices, available checks, editions, excluded paths, and settings notes", () => {
    const paths = everyOk({ entries: [FILE_A, FILE_B, "dist"] as const, resolve: createRepoPath });
    assert(paths.outcome === "ok");
    const [fileA, fileB, dist] = paths.value;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const selectsCast = createSelectsCast(firstEdition.value);
    const available: Check = { ...CAST_CHECK, name: "syntax" };

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      selection: {
        ...selectsCast,
        selected: [
          {
            ...createCastSelection(firstEdition.value),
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
            check: CLOCK_CHECK,
            choice: { state: "not-adopted" },
          },
        ],
        notRun: [
          {
            address: { ruleSet: TOOL_RULE_SET, check: "branch-in-a-test#test-body" },
            check: TEST_BODY_CHECK,
            choice: { state: "not-run" },
          },
        ],
      },
      excluded: [dist],
      notes: [{ kind: "declared-not-read", key: "layers" }],
      available: [available],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      excluded: ["dist"],
      "not-adopted": [CLOCK_CHECK],
      "not-run": [TEST_BODY_CHECK],
      editions: [{ check: CAST_CHECK, engine: ESLINT_ENGINE, edition: "1", latest: "2" }],
      available: [available],
      "settings-notes": [{ kind: "declared-not-read", key: "layers" }],
    });
  });

  it("reports each misnamed rule id the runs found", () => {
    const paths = everyOk({
      entries: [FILE_A, FILE_B, PROJECTION_FILE] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [fileA, fileB, projectionFile] = paths.value;
    const misnamed: MisnamedRuleId = {
      kind: "version-1-id",
      ruleId: "hone/no-class-authoring",
      file: fileA,
      line: 2,
      text: "// eslint-disable-next-line hone/no-class-authoring",
      replacedBy: ["hone/authored-class-or-this#class-keyword"],
    };

    const report = namedRunReportOf({
      ...REQUEST,
      tracked: [fileA, fileB],
      runs: [
        {
          ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
          misnamedRuleIds: [misnamed],
        },
      ],
    });

    expect(report).toMatchObject({ misnamed: [misnamed] });
  });
});

it("reports unavailable landing records in the no-new-findings assessment", () => {
  const paths = everyOk({ entries: [FILE_A, FILE_B] as const, resolve: createRepoPath });
  assert(paths.outcome === "ok");
  const [fileA, fileB] = paths.value;
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");

  const request: RunReportRequest = {
    ...REQUEST,
    tracked: [fileA, fileB],
    answer: answerCountedFindings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingCommit.value,
    },
    records: { ...REQUEST.records, base: { measured: "no", base: { state: "not-given" } } },
  };

  const report = namedRunReportOf(request);

  expect(report).toMatchObject({
    debtComparison: { revision: landingCommit.value, issues: [{ kind: "base-unavailable" }] },
  });
});

const createCastLocationInA = (request: {
  readonly file: RepoPath;
  readonly locationsFile: RepoPath;
}): PlacedRecord => {
  const carried = createCarriedLocation({
    file: request.file,
    index: 0,
    locationsFile: request.locationsFile,
  });
  return {
    ...carried,
    record: {
      ...carried.record,
      kind: "authorised-location",
      symptom: CAST_CHECK.symptom,
      reach: { reaches: "one-check", check: CAST_CHECK },
      file: request.file,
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
  readonly file: RepoPath;
  readonly hit: BoundCheckHit;
  readonly projectionFile: RepoPath;
}): Omit<RunReportRequest, "touched"> => ({
  ...REQUEST,
  answer: answerCountedFindings,
  changed: new Set([request.file]),
  tracked: [request.file],
  selection: createSelectsCast(request.edition),
  runs: [
    {
      ...createEslintRun({
        hits: [request.hit],
        projection: "current",
        candidate: request.file,
        projectionFile: request.projectionFile,
      }),
      measured: [request.hit],
    },
  ],
});

it("totals a changed file's finding held only by the proposal against a landing total of zero", () => {
  const paths = everyOk({
    entries: [FILE_A, PROJECTION_FILE, LOCATION_FILE] as const,
    resolve: createRepoPath,
  });
  assert(paths.outcome === "ok");
  const [fileA, projectionFile, locationsFile] = paths.value;
  const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
  const castLocation = createCastLocationInA({ file: fileA, locationsFile });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    file: fileA,
    hit: castHit,
    projectionFile,
  });

  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [castLocation] },
  };

  const report = namedRunReportOf(request);

  expect(report).toMatchObject({
    findings: [],
    judged: "counted-debt",
    checkTotals: [{ check: CAST_HIT.check, landing: 0, observed: 1, files: [fileA] }],
    debtComparison: {
      issues: [
        { kind: "increased", check: CAST_HIT.check, files: [fileA], ceiling: 0, observed: 1 },
      ],
    },
  });
});

it("leaves out of the totals a finding answered by a landing location", () => {
  const paths = everyOk({
    entries: [FILE_A, PROJECTION_FILE, LOCATION_FILE] as const,
    resolve: createRepoPath,
  });
  assert(paths.outcome === "ok");
  const [fileA, projectionFile, locationsFile] = paths.value;
  const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
  const castLocation = createCastLocationInA({ file: fileA, locationsFile });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    file: fileA,
    hit: castHit,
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
      records: [castLocation],
      base: { measured: "yes", placements: [castLocation] },
    },
  };

  const report = namedRunReportOf(request);

  expect(report).toMatchObject({
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: { issues: [] },
  });
});

it("refuses unmeasured files in the engine's verified scope and stale projection", () => {
  const paths = everyOk({
    entries: [FILE_A, FILE_B, PROJECTION_FILE, "tsconfig.json", "hone.eslint.d.mts"] as const,
    resolve: createRepoPath,
  });
  assert(paths.outcome === "ok");
  const [fileA, fileB, projectionFile, config, output] = paths.value;
  const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selectsCast = createSelectsCast(firstEdition.value);
      const run: NamedEngineRun = {
    ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
    coverage: {
      kind: "scoped",
      candidateFiles: [fileA, fileB, config, output],
      inapplicable: [{ check: CAST_HIT.check, file: fileB }],
    },
    measured: [castHit],
    comparedOutputs: [output],
  };
  const request: RunReportRequest = {
    ...REQUEST,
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

  const unknown = namedRunReportOf({ ...request, runs: [run] });

  const stale = namedRunReportOf({
    ...request,
    runs: [{ ...run, projection: "out-of-date", projectionFile }],
  });

  expect(unknown).toMatchObject({
    debtComparison: { issues: [{ kind: "unmeasured", file: config }] },
  });
  expect(stale).toMatchObject({ debtComparison: { issues: [{ kind: "projection-unmeasured" }] } });
});

it("refuses a counted report when a child run did not report candidate scope", () => {
  const paths = everyOk({ entries: [FILE_A, PROJECTION_FILE] as const, resolve: createRepoPath });
  assert(paths.outcome === "ok");
  const [fileA, projectionFile] = paths.value;
  const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selectsCast = createSelectsCast(firstEdition.value);

  const report = namedRunReportOf({
    ...REQUEST,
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
        ...createEslintRun({ hits: [], projection: "current", candidate: fileA, projectionFile }),
        coverage: { kind: "scope-unavailable" },
        measured: [castHit],
      },
    ],
  });

  expect(report).toMatchObject({
    judged: "counted-debt",
    debtComparison: { issues: [{ kind: "coverage-unavailable", engines: [ESLINT] }] },
  });
});

it("hands the landing's file-wide directives to the comparison, which baselines the pair and leaves it out of the totals", () => {
  const paths = everyOk({
    entries: [FILE_A, PROJECTION_FILE, LOCATION_FILE] as const,
    resolve: createRepoPath,
  });
  assert(paths.outcome === "ok");
  const [fileA, projectionFile, locationsFile] = paths.value;
  const castHit: BoundCheckHit = { ...CAST_HIT, file: fileA };
  const castLocation = createCastLocationInA({ file: fileA, locationsFile });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const countedCastInA = createCountedCastInA({
    edition: firstEdition.value,
    file: fileA,
    hit: castHit,
    projectionFile,
  });
  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([fileA]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [castLocation] },
    landing: [{ check: CAST_HIT.check, file: fileA, landing: "file-wide" }],
  };

  const report = namedRunReportOf(request);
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

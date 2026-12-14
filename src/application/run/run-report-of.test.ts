import { assert, describe, expect, it } from "vitest";

import { createCheckEngines } from "../../domain/language-layer/rule-content.ts";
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
import {
  answerCountedFindings,
  answerFindingsCountedFor,
  answerFindings,
  type FindingAssessment,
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
import { repoPathOf } from "../../domain/repository/repo-path-of.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { ClauseAddress } from "../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import type { BoundCheckHit, BoundCheckException } from "../../domain/runner/check-observations.ts";
import type { ChecksSliceProblem, MisnamedRuleId } from "../../domain/runner/checks-run-report.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { NamedEngineProjection, NamedEngineRun } from "../ports/engine/engine-run.ts";
import { type RunReportRequest, createNamedRunReport } from "./run-report-of.ts";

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

const FILE_A = repoPathOf("src/a.ts");

const FILE_B = repoPathOf("src/b.ts");

const DEBT_FILE = repoPathOf("hone-records/debt/claimed-type.json");

const CAST_HIT: BoundCheckHit = {
  ruleSet: "hone",
  file: FILE_A,
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
  check: "claimed-type#cast-expressions",
};

const CAST_FINDING = { ...CAST_HIT, mechanism: ESLINT, ruleSet: TOOL_RULE_SET };

const PROJECTION_FILE = repoPathOf("hone.eslint.mjs");

const PROJECTIONS = {
  none: { projection: "none" },
  current: { projection: "current-with-file", projectionFile: PROJECTION_FILE },
  "out-of-date": { projection: "out-of-date", projectionFile: PROJECTION_FILE },
  missing: { projection: "missing", projectionFile: PROJECTION_FILE },
  "not-included": {
    projection: "not-included",
    projectionFile: PROJECTION_FILE,
    recovery: { kind: "include-projection" },
  },
} satisfies Record<
  "none" | "current" | "out-of-date" | "missing" | "not-included",
  NamedEngineProjection
>;

const eslintRunOf = (request: {
  readonly hits: readonly BoundCheckHit[];
  readonly projection: keyof typeof PROJECTIONS;
}): NamedEngineRun => ({
  mechanism: ESLINT,
  ...request,
  nativeExceptions: [],
  coverableKinds: ["config-override", "inline-disable"],
  ...PROJECTIONS[request.projection],
  coverage: { kind: "scoped", candidateFiles: [FILE_A], inapplicable: [] },
  comparedOutputs: [],
  slices: [],
  measured: request.hits,
  nestedConfigurations: [],
  unprojectedFolders: [],
  misnamedRuleIds: [],
});

const debtAt = (request: {
  readonly file: Debt["file"];
  readonly index: number;
}): PlacedRecord => ({
  place: { file: DEBT_FILE, index: request.index },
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

const LOCATION_FILE = repoPathOf("hone-records/authorised-locations/claimed-type.json");

const carriedLocationAt = (request: {
  readonly file: Debt["file"];
  readonly index: number;
}): PlacedRecord => ({
  place: { file: LOCATION_FILE, index: request.index },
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
    catalogue: catalogue.reportCatalogue,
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
    tracked: [FILE_A, FILE_B],
    nestedRepositories: [],
    unmatchedExcludes: [],
    content: createCheckEngines({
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
  it.each(["not-included", "current", "out-of-date"] as const)(
    "names the nested folder once when the %s projection measured nothing",
    (projection) => {
      const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
      assert(addresses.outcome === "ok");
      const [clockSources, testBodyLogic, castExpressions] = addresses.value;
      const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
      const nested = repoPathOf("packages/web");

      const report = createNamedRunReport({
        ...runRequest,
        runs: [{ ...eslintRunOf({ hits: [], projection }), nestedConfigurations: [nested] }],
      });

      expect(report).toMatchObject({
        unmeasured: [
          {
            kind: "engine-not-run",
            engine: { name: ESLINT },
            projection: "not-included",
            file: repoPathOf("hone.eslint.mjs"),
            nestedConfigurations: [nested],
            recovery: { kind: "include-projection" },
          },
        ],
        assessment: [],
      });
    },
  );

  it("keeps a nested projection gap as a partial assessment beside parent findings", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const nested = repoPathOf("packages/web");

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      runs: [
        {
          ...eslintRunOf({ hits: [CAST_HIT], projection: "current" }),
          measured: [{ check: CAST_HIT.check, file: FILE_A, ruleSet: TOOL_RULE_SET }],
          nestedConfigurations: [nested],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [CAST_FINDING],
      debtFindingCounts: createFindingCounts({ findings: [CAST_FINDING] }),
      symptoms: [CLAIMED_TYPE],
      assessment: [{ concern: "nested-projection", engine: { name: ESLINT }, folders: [nested] }],
    });
  });

  it("reports a finding no record answers, naming its mechanism, with the note of its symptom", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      runs: [eslintRunOf({ hits: [CAST_HIT], projection: "current" })],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [CAST_FINDING],
      debtFindingCounts: createFindingCounts({ findings: [CAST_FINDING] }),
      symptoms: [CLAIMED_TYPE],
    });
  });

  it("lists a symptom once when findings of its check fall in several files", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const secondHit: BoundCheckHit = { ...CAST_HIT, file: FILE_B };

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      runs: [eslintRunOf({ hits: [CAST_HIT, secondHit], projection: "current" })],
    });

    expect(report).toMatchObject({ symptoms: [CLAIMED_TYPE] });
  });

  it("lists Hone's symptom and a team's same-named symptom apart when both checks find", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest, reportCatalogue, castCheck } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const castSelection = createCastSelection({ edition: firstEdition.value, castExpressions });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const teamCastCheck: Check = {
      ...castCheck,
      symptom: { ruleSet: acme, name: "claimed-type" },
      clause: { ...castExpressions, ruleSet: acme },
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
    const teamHit: BoundCheckHit = { ...CAST_HIT, ruleSet: acme, file: FILE_B };

    const report = createNamedRunReport({
      ...runRequest,
      selection,
      catalogue: {
        ...reportCatalogue,
        symptoms: [CLAIMED_TYPE, teamClaimedType],
        checks: [castCheck, teamCastCheck],
      },
      content: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...castCheck, heldSymptom: CLAIMED_TYPE },
              { ...teamCastCheck, heldSymptom: teamClaimedType },
            ],
          },
        ],
      }),
      runs: [eslintRunOf({ hits: [CAST_HIT, teamHit], projection: "current" })],
    });

    expect(report).toMatchObject({ symptoms: [CLAIMED_TYPE, teamClaimedType] });
  });

  it("keeps the selected team owner when Hone declares the same local check", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest, reportCatalogue, castCheck } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const castSelection = createCastSelection({ edition: firstEdition.value, castExpressions });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
    const teamClaimedType: Symptom = { ...CLAIMED_TYPE, ruleSet: acme };
    const teamCastCheck: Check = {
      ...castCheck,
      symptom: { ruleSet: acme, name: "claimed-type" },
      clause: { ...castExpressions, ruleSet: acme },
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

    const report = createNamedRunReport({
      ...runRequest,
      selection,
      catalogue: {
        ...reportCatalogue,
        symptoms: [CLAIMED_TYPE, teamClaimedType],
        checks: [castCheck, teamCastCheck],
      },
      content: createCheckEngines({
        catalogues: [
          {
            checks: [
              { ...castCheck, heldSymptom: CLAIMED_TYPE },
              { ...teamCastCheck, heldSymptom: teamClaimedType },
            ],
          },
        ],
      }),
      runs: [eslintRunOf({ hits: [{ ...CAST_HIT, ruleSet: acme }], projection: "current" })],
    });

    expect(report).toMatchObject({
      findings: [{ ...CAST_FINDING, ruleSet: acme }],
      symptoms: [teamClaimedType],
    });
  });

  it("counts measured findings for both owners of the same local check", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const landing = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
    assert(landing.outcome === "ok");
    const cast = createCastSelection({ edition: edition.value, castExpressions });
    const acmeName = createRuleSetName("acme");
    assert(acmeName.outcome === "ok");
    const acme = { name: acmeName.value };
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
    const teamHit = { ...CAST_HIT, ruleSet: acme };

    const report = createNamedRunReport({
      ...fixtures.runRequest,
      answer: answerCountedFindings,
      catalogue: { ...fixtures.reportCatalogue, checks: [fixtures.castCheck, teamCheck] },
      content: createCheckEngines({
        catalogues: [{ checks: [{ ...fixtures.castCheck, heldSymptom: CLAIMED_TYPE }, teamCheck] }],
      }),
      selection: { ...fixtures.runRequest.selection, selected: [cast, selected] },
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([FILE_A]),
        landingRevision: landing.value,
      },
      changed: new Set([FILE_A]),
      runs: [
        eslintRunOf({ hits: [CAST_HIT], projection: "current" }),
        { ...eslintRunOf({ hits: [teamHit], projection: "none" }), mechanism: "walker" },
      ],
    });

    expect(report).toMatchObject({
      debtComparison: {
        issues: [
          {
            kind: "increased",
            check: "acme/claimed-type#cast-expressions",
            ceiling: 0,
            observed: 1,
          },
          { kind: "increased", check: "claimed-type#cast-expressions", ceiling: 0, observed: 1 },
        ],
      },
    });
  });

  it("reports a Walker finding with the named check’s catalogue symptom", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest, clockCheck } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const clockHit: BoundCheckHit = {
      ruleSet: "hone",
      check: "date-used-directly#clock-sources",
      file: FILE_A,
      anchor: { line: 2, column: 0 },
      snippet: "startedAt",
    };

    const report = createNamedRunReport({
      ...runRequest,
      selection: {
        ...selectsCast,
        selected: [
          {
            address: { ruleSet: TOOL_RULE_SET, check: "date-used-directly#clock-sources" },
            check: clockCheck,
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
      runs: [{ ...eslintRunOf({ hits: [clockHit], projection: "current" }), mechanism: AUDIT }],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [{ ...clockHit, mechanism: AUDIT, ruleSet: TOOL_RULE_SET }],
      debtFindingCounts: createFindingCounts({ findings: [clockHit] }),
      symptoms: [DATE_USED_DIRECTLY],
    });
  });

  it("reports a finding a record answers as answered, the record as not stale, and the findings the debt answers as its count", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_A, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [eslintRunOf({ hits: [CAST_HIT], projection: "current" })],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      answered: [{ finding: CAST_FINDING, by: [debt] }],
      debtCounts: [
        {
          place: debt.place,
          debt: debt.record,
          answered: 1,
          checks: [{ check: "claimed-type#cast-expressions", answered: 1 }],
        },
      ],
      debtFindingCounts: createFindingCounts({ findings: [CAST_FINDING] }),
    });
  });

  it("reports an inline disable a record holds as held by that record, and the record as not stale but unjudged for its base", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const location = carriedLocationAt({ file: FILE_A, index: 0 });
    const disable: BoundCheckException = {
      ruleSet: "hone",
      kind: "inline-disable",
      check: "claimed-type#cast-expressions",
      file: FILE_A,
      line: 3,
      text: "// eslint-disable-next-line",
      reach: "one-check",
      extent: "lines",
    };

    const report = createNamedRunReport({
      ...runRequest,
      records: { ...NO_RECORDS, records: [location] },
      runs: [
        {
          ...eslintRunOf({ hits: [], projection: "current" }),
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_B, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      unmatchedExcludes: [repoPathOf("dist"), repoPathOf("coverage")],
      runs: [
        {
          ...eslintRunOf({ hits: [CAST_HIT], projection: "current" }),
          measured: [
            { check: CAST_HIT.check, file: FILE_A, ruleSet: TOOL_RULE_SET },
            { check: CAST_HIT.check, file: FILE_B, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [CAST_FINDING],
      debtFindingCounts: createFindingCounts({ findings: [CAST_FINDING] }),
      stale: [
        { kind: "record", record: { placed: debt, reason: "credited-nothing" } },
        { kind: "exclude", exclude: repoPathOf("dist") },
        { kind: "exclude", exclude: repoPathOf("coverage") },
      ],
      symptoms: [CLAIMED_TYPE],
    });
  });

  it("reports each authorised location whose binding lacks a specific its findings report as stale, after the exclude entries", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const location = carriedLocationAt({ file: FILE_A, index: 0 });
    const answer: FindingAssessment = () => ({
      judged: "touched-debt",
      unmeasured: [],
      findings: [CAST_FINDING],
      answered: [],
      held: [],
      stale: [],
      lacking: [{ placed: location, lacking: ["target-type"] }],
      unreported: [],
      unjudged: [],
      forfeited: [],
      paid: [],
      unrecorded: [],
      debtCounts: [],
      debtFindingCounts: createFindingCounts({ findings: [] }),
    });

    const report = createNamedRunReport({
      ...runRequest,
      answer,
      selection: selectsCast,
      unmatchedExcludes: [repoPathOf("dist")],
      runs: [eslintRunOf({ hits: [CAST_HIT], projection: "current" })],
    });

    expect(report).toMatchObject({
      stale: [
        { kind: "exclude", exclude: repoPathOf("dist") },
        { kind: "lacking-binding", lacking: { placed: location, lacking: ["target-type"] } },
      ],
    });
  });

  it("reports each authorised location binding a specific its check's edition does not report as stale, naming the edition its binding reports it from", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const editions = everyOk({ entries: ["1", "2"] as const, resolve: createEdition });
    assert(editions.outcome === "ok");
    const [firstEdition, secondEdition] = editions.value;
    const castSelection = createCastSelection({ edition: firstEdition, castExpressions });
    const selectsCast = {
      ...createSelectsCast({ edition: firstEdition, castExpressions }),
      selected: [
        {
          ...castSelection,
          binding: {
            ...castSelection.binding,
            findingSpecificsFrom: { "target-type": secondEdition },
          },
        },
      ],
    };
    const location = carriedLocationAt({ file: FILE_A, index: 0 });
    const answer: FindingAssessment = () => ({
      judged: "touched-debt",
      unmeasured: [],
      findings: [CAST_FINDING],
      answered: [],
      held: [],
      stale: [],
      lacking: [],
      unreported: [
        {
          placed: location,
          unreported: [{ specific: "target-type", check: "claimed-type#cast-expressions" }],
        },
      ],
      unjudged: [],
      forfeited: [],
      paid: [],
      unrecorded: [],
      debtCounts: [],
      debtFindingCounts: createFindingCounts({ findings: [] }),
    });

    const report = createNamedRunReport({
      ...runRequest,
      answer,
      selection: selectsCast,
      runs: [eslintRunOf({ hits: [CAST_HIT], projection: "current" })],
    });

    expect(report).toMatchObject({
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_B, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...eslintRunOf({ hits: [CAST_HIT], projection: "current" }),
          measured: [
            { check: CAST_HIT.check, file: FILE_A, ruleSet: TOOL_RULE_SET },
            { check: CAST_HIT.check, file: FILE_B, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [CAST_FINDING],
      debtFindingCounts: createFindingCounts({ findings: [CAST_FINDING] }),
      stale: [{ kind: "record", record: { placed: debt, reason: "credited-nothing" } }],
      symptoms: [CLAIMED_TYPE],
    });
  });

  it("calls a record unjudged for its file, not stale, when the engine measuring its check was not in effect, since nothing was measured", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_A, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        eslintRunOf({
          hits: [],
          projection: "not-included",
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
          file: repoPathOf("hone.eslint.mjs"),
          nestedConfigurations: [],
          recovery: { kind: "include-projection" },
        },
      ],
    });
  });

  it("calls a record unjudged for its file, not stale, when a package slice is missing and the engine measured no file under a current root projection, and says the engine measured nothing", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_A, index: 0 });
    const missingSlice: ChecksSliceProblem = {
      file: repoPathOf("packages/a/hone.eslint.mjs"),
      state: "missing",
    };

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [{ ...eslintRunOf({ hits: [], projection: "current" }), slices: [missingSlice] }],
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_A, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [eslintRunOf({ hits: [], projection: "out-of-date" })],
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
          file: repoPathOf("hone.eslint.mjs"),
        },
      ],
    });
  });

  it("calls a record stale once the engine measured its check at its file and nothing credited it", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_B, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...eslintRunOf({ hits: [], projection: "current" }),
          measured: [
            { check: "claimed-type#cast-expressions", file: FILE_B, ruleSet: TOOL_RULE_SET },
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_A, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      tracked: [FILE_B],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...eslintRunOf({ hits: [], projection: "current" }),
          measured: [
            { check: "claimed-type#cast-expressions", file: FILE_B, ruleSet: TOOL_RULE_SET },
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_A, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      excluded: [FILE_A],
      tracked: [FILE_B],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...eslintRunOf({ hits: [], projection: "current" }),
          measured: [
            { check: "claimed-type#cast-expressions", file: FILE_B, ruleSet: TOOL_RULE_SET },
          ],
        },
      ],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      excluded: [FILE_A],
      stale: [{ kind: "record", record: { placed: debt, reason: "file-excluded" } }],
    });
  });

  it("calls a record stale when generated holds its file and its check reads generated", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const cast = createCastSelection({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_A, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: {
        ...createSelectsCast({ edition: firstEdition.value, castExpressions }),
        selected: [{ ...cast, binding: { ...cast.binding, conventions: ["generated"] } }],
      },
      generated: [{ files: [FILE_A], outsideParty: "openapi" }],
      tracked: [FILE_A, FILE_B],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...eslintRunOf({ hits: [], projection: "current" }),
          measured: [
            { check: "claimed-type#cast-expressions", file: FILE_B, ruleSet: TOOL_RULE_SET },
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: repoPathOf("packages/web/a.ts"), index: 0 });
    const nested = repoPathOf("packages/web");

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      nestedRepositories: [nested],
      tracked: [FILE_B],
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...eslintRunOf({ hits: [], projection: "current" }),
          measured: [
            { check: "claimed-type#cast-expressions", file: FILE_B, ruleSet: TOOL_RULE_SET },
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_B, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      records: { ...NO_RECORDS, records: [debt] },
      runs: [
        {
          ...eslintRunOf({ hits: [], projection: "current" }),
          measured: [
            { check: "claimed-type#cast-expressions", file: FILE_A, ruleSet: TOOL_RULE_SET },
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const debt = debtAt({ file: FILE_A, index: 0 });

    const report = createNamedRunReport({
      ...runRequest,
      selection: selectsCast,
      touched: { measured: "yes", paths: new Set([FILE_A]) },
      records: { ...NO_RECORDS, records: [debt] },
      runs: [eslintRunOf({ hits: [CAST_HIT], projection: "current" })],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      findings: [CAST_FINDING],
      debtFindingCounts: createFindingCounts({ findings: [CAST_FINDING] }),
      forfeited: [debt],
      symptoms: [CLAIMED_TYPE],
    });
  });

  it("carries what the records reading found: refused records, notes and the records carried from version 1", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const carried: PlacedRecord = {
      place: { file: DEBT_FILE, index: 3 },
      record: {
        kind: "debt",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        reach: WHOLE_SYMPTOM,
        file: FILE_B,
        holding: { held: "carried", entry: {}, lacks: [], standing: { judgement: "established" } },
      },
    };
    const refused: RefusedRecord = {
      place: { file: DEBT_FILE, index: 1 },
      refusals: [{ kind: "carried-changed-since-base" }],
    };

    const report = createNamedRunReport({
      ...runRequest,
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

describe("createNamedRunReport, what the run could not measure", () => {
  it("lists unmeasured forfeiture before unmeasured carryover and a missing engine projection", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      touched: { measured: "no", base: { state: "not-given" } },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: { state: "not-given" } },
        records: [
          debtAt({ file: FILE_B, index: 0 }),
          carriedLocationAt({ file: FILE_A, index: 1 }),
        ],
      },
      runs: [eslintRunOf({ hits: [], projection: "missing" })],
    });

    expect(report).toMatchObject({
      unmeasured: [
        { kind: "forfeiture-unmeasured", base: { state: "not-given" } },
        { kind: "import-unmeasured", base: { state: "not-given" } },
        {
          kind: "engine-not-run",
          engine: ESLINT_ENGINE,
          projection: "missing",
          file: repoPathOf("hone.eslint.mjs"),
        },
      ],
    });
  });

  it("lists a projection that differs from what project writes now as a projection problem", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      runs: [eslintRunOf({ hits: [], projection: "out-of-date" })],
    });

    expect(report).toMatchObject({
      "projection-problems": [
        {
          scope: "projection",
          engine: ESLINT_ENGINE,
          state: "out-of-date",
          file: repoPathOf("hone.eslint.mjs"),
        },
      ],
    });
  });

  it("counts the debt records not checked for forfeiture when forfeiture is left elsewhere", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      touched: { measured: "elsewhere" },
      records: {
        ...NO_RECORDS,
        records: [debtAt({ file: FILE_A, index: 0 }), debtAt({ file: FILE_B, index: 1 })],
      },
    });

    expect(report).toMatchObject({
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 2 }],
    });
  });

  it("counts the debt records left to a later change, listing nothing unmeasured, when the base holds no settings file", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      touched: { measured: "later-change" },
      records: {
        ...NO_RECORDS,
        records: [debtAt({ file: FILE_A, index: 0 }), debtAt({ file: FILE_B, index: 1 })],
      },
    });

    expect(report).toMatchObject({
      unmeasured: [],
      forfeited: [],
      assessment: [{ concern: "forfeiture", assessedBy: "later-change", debts: 2 }],
    });
  });

  it("counts the carried records left to another run when forfeiture is left elsewhere and no base was measured, listing each both unjudged for its base and stale", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      touched: { measured: "elsewhere" },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: { state: "not-given" } },
        records: [carriedLocationAt({ file: FILE_A, index: 0 })],
      },
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      stale: [
        {
          kind: "record",
          record: {
            placed: carriedLocationAt({ file: FILE_A, index: 0 }),
            reason: "credited-nothing",
          },
        },
      ],
      unjudged: [
        { placed: carriedLocationAt({ file: FILE_A, index: 0 }), cause: "base-not-measured" },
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const gitFailed = {
      state: "git-failed",
      revision: "origin/main",
      gitMessage: "fatal: bad object",
    } as const;

    const report = createNamedRunReport({
      ...runRequest,
      touched: { measured: "elsewhere" },
      records: {
        ...NO_RECORDS,
        base: { measured: "no", base: gitFailed },
        records: [carriedLocationAt({ file: FILE_A, index: 0 })],
      },
    });

    expect(report).toMatchObject({
      unmeasured: [{ kind: "import-unmeasured", base: gitFailed }],
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 0 }],
    });
  });

  it("counts no carried records left to another run when forfeiture is left elsewhere but the base was measured", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const report = createNamedRunReport({
      ...runRequest,
      touched: { measured: "elsewhere" },
      records: { ...NO_RECORDS, records: [carriedLocationAt({ file: FILE_A, index: 0 })] },
    });

    expect(report).toMatchObject({
      assessment: [{ concern: "forfeiture", assessedBy: "elsewhere", debts: 0 }],
    });
  });
});

describe("createNamedRunReport, the selection and the settings", () => {
  it("lists the named choices, available checks, editions, excluded paths, and settings notes", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest, castCheck, clockCheck, testBodyCheck } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
    const available: Check = { ...castCheck, name: "syntax" };

    const report = createNamedRunReport({
      ...runRequest,
      selection: {
        ...selectsCast,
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
      excluded: [repoPathOf("dist")],
      notes: [{ kind: "declared-not-read", key: "layers" }],
      available: [available],
    });

    expect(report).toEqual({
      ...EMPTY_REPORT,
      excluded: ["dist"],
      "not-adopted": [clockCheck],
      "not-run": [testBodyCheck],
      editions: [{ check: castCheck, engine: ESLINT_ENGINE, edition: "1", latest: "2" }],
      available: [available],
      "settings-notes": [{ kind: "declared-not-read", key: "layers" }],
    });
  });

  it("reports each misnamed rule id the runs found", () => {
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const misnamed: MisnamedRuleId = {
      kind: "version-1-id",
      ruleId: "hone/no-class-authoring",
      file: FILE_A,
      line: 2,
      text: "// eslint-disable-next-line hone/no-class-authoring",
      replacedBy: ["hone/authored-class-or-this#class-keyword"],
    };

    const report = createNamedRunReport({
      ...runRequest,
      runs: [{ ...eslintRunOf({ hits: [], projection: "current" }), misnamedRuleIds: [misnamed] }],
    });

    expect(report).toMatchObject({ misnamed: [misnamed] });
  });
});

it("reports unavailable landing records in the no-new-findings assessment", () => {
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");

  const request: RunReportRequest = {
    ...runRequest,
    answer: answerCountedFindings,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set(),
      landingRevision: landingCommit.value,
    },
    records: { ...runRequest.records, base: { measured: "no", base: { state: "not-given" } } },
  };

  const report = createNamedRunReport(request);

  expect(report).toMatchObject({
    debtComparison: { revision: landingCommit.value, issues: [{ kind: "base-unavailable" }] },
  });
});

const CARRIED_IN_A = carriedLocationAt({ file: FILE_A, index: 0 });

const CAST_LOCATION_IN_A: PlacedRecord = {
  ...CARRIED_IN_A,
  record: {
    ...CARRIED_IN_A.record,
    kind: "authorised-location",
    symptom: CAST_CHECK.symptom,
    reach: { reaches: "one-check", check: CAST_CHECK },
    file: FILE_A,
    holding: {
      held: "carried",
      entry: { reason: "A cast at the handoff" },
      lacks: [],
      standing: { judgement: "established" },
      binding: {},
    },
  },
};

const createCountedCastInA = (request: {
  readonly edition: Edition;
  readonly runRequest: RunReportRequest;
  readonly castExpressions: ClauseAddress;
}): Omit<RunReportRequest, "touched"> => ({
  ...request.runRequest,
  answer: answerCountedFindings,
  changed: new Set([FILE_A]),
  tracked: [FILE_A],
  selection: createSelectsCast(request),
  runs: [{ ...eslintRunOf({ hits: [CAST_HIT], projection: "current" }), measured: [CAST_HIT] }],
});

it("totals a changed file's finding held only by the proposal against a landing total of zero", () => {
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
  });

  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([FILE_A]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [CAST_LOCATION_IN_A] },
  };

  const report = createNamedRunReport(request);

  expect(report).toMatchObject({
    findings: [],
    judged: "counted-debt",
    checkTotals: [{ check: CAST_HIT.check, landing: 0, observed: 1, files: [FILE_A] }],
    debtComparison: {
      issues: [
        { kind: "increased", check: CAST_HIT.check, files: [FILE_A], ceiling: 0, observed: 1 },
      ],
    },
  });
});

it("leaves out of the totals a finding answered by a landing location", () => {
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
  });

  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([FILE_A]),
      landingRevision: landingCommit.value,
    },
    records: {
      ...NO_RECORDS,
      records: [CAST_LOCATION_IN_A],
      base: { measured: "yes", placements: [CAST_LOCATION_IN_A] },
    },
  };

  const report = createNamedRunReport(request);

  expect(report).toMatchObject({
    judged: "counted-debt",
    checkTotals: [],
    debtComparison: { issues: [] },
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
    const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const { runRequest, castCheck } = createReportFixtures({
      clockSources,
      testBodyLogic,
      castExpressions,
    });
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const request: RunReportRequest = {
      ...runRequest,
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
      check: castCheck,
      forfeiture: "no-new-findings",
      ...standing,
    };

    const report = createNamedRunReport(request);

    expect(report.forfeitures).toEqual([expected]);
  },
);

it("lists each check whose override the run's own forfeiture replaced, with the forfeiture that replaced it", () => {
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest, castCheck } = createReportFixtures({
    clockSources,
    testBodyLogic,
    castExpressions,
  });
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const request: RunReportRequest = {
    ...runRequest,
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

  expect(report).toMatchObject({
    forfeitures: [
      { check: castCheck, forfeiture: "no-new-findings", standing: "replaced", by: "this-run" },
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

const DEBT_IN_A = debtAt({ file: FILE_A, index: 0 });

it.each([
  {
    holding: "pays on touch",
    counted: PAYING_CAST,
    forfeited: [DEBT_IN_A],
    findings: [CAST_FINDING],
  },
  { holding: "is held to its count", counted: COUNTED_CAST, forfeited: [], findings: [] },
])(
  "forfeits a touched file's debt only when its check $holding",
  ({ counted, forfeited, findings }) => {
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
    });
    const request: RunReportRequest = {
      ...countedCastInA,
      answer: answerFindingsCountedFor({ counted }),
      touched: {
        measured: "pinned-ancestor",
        paths: new Set([FILE_A]),
        landingRevision: landingCommit.value,
      },
      records: {
        ...NO_RECORDS,
        records: [DEBT_IN_A],
        base: { measured: "yes", placements: [DEBT_IN_A] },
      },
    };

    const report = createNamedRunReport(request);

    expect(report).toMatchObject({ judged: "counted-debt", forfeited, findings });
  },
);

it("leaves a check that pays on touch out of the count comparison", () => {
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
  });
  const request: RunReportRequest = {
    ...countedCastInA,
    answer: answerFindingsCountedFor({ counted: PAYING_CAST }),
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([FILE_A]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [CAST_LOCATION_IN_A] },
  };

  const report = createNamedRunReport(request);

  expect(report).toMatchObject({ checkTotals: [], debtComparison: { issues: [] } });
});

it("refuses unmeasured files in the engine's verified scope and stale projection", () => {
  const addresses = everyOk({ entries: REPORT_ADDRESSES, resolve: createClauseAddress });
  assert(addresses.outcome === "ok");
  const [clockSources, testBodyLogic, castExpressions] = addresses.value;
  const { runRequest } = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
  const landingCommit = createCommit("5e1f00d5e1f00d5e1f00d5e1f00d5e1f00d5e1f0");
  assert(landingCommit.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const selectsCast = createSelectsCast({ edition: firstEdition.value, castExpressions });
  const config = repoPathOf("tsconfig.json");
  const output = repoPathOf("hone.eslint.d.mts");
  const run: NamedEngineRun = {
    ...eslintRunOf({ hits: [], projection: "current" }),
    coverage: {
      kind: "scoped",
      candidateFiles: [FILE_A, FILE_B, config, output],
      inapplicable: [{ check: CAST_HIT.check, file: FILE_B, ruleSet: TOOL_RULE_SET }],
    },
    measured: [CAST_HIT],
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
    changed: new Set([FILE_A, FILE_B, config, output]),
    tracked: [FILE_A, FILE_B, config, output],
    selection: selectsCast,
  };

  const unknown = createNamedRunReport({ ...request, runs: [run] });

  const stale = createNamedRunReport({
    ...request,
    runs: [{ ...run, projection: "out-of-date", projectionFile: repoPathOf("hone.eslint.mjs") }],
  });

  expect(unknown).toMatchObject({
    debtComparison: { issues: [{ kind: "unmeasured", file: config }] },
  });
  expect(stale).toMatchObject({ debtComparison: { issues: [{ kind: "projection-unmeasured" }] } });
});

it("refuses a counted report when a child run did not report candidate scope", () => {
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
    tracked: [FILE_A],
    selection: selectsCast,
    runs: [
      {
        ...eslintRunOf({ hits: [], projection: "current" }),
        coverage: { kind: "scope-unavailable" },
        measured: [CAST_HIT],
      },
    ],
  });

  expect(report).toMatchObject({
    judged: "counted-debt",
    debtComparison: { issues: [{ kind: "coverage-unavailable", engines: [ESLINT] }] },
  });
});

it("hands the landing's file-wide directives to the comparison, which baselines the pair and leaves it out of the totals", () => {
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
  });
  const request: RunReportRequest = {
    ...countedCastInA,
    touched: {
      measured: "pinned-ancestor",
      paths: new Set([FILE_A]),
      landingRevision: landingCommit.value,
    },
    records: { ...NO_RECORDS, records: [CAST_LOCATION_IN_A] },
    landing: [
      { check: CAST_HIT.check, file: FILE_A, ruleSet: CAST_HIT.ruleSet, landing: "file-wide" },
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
    baselined: [{ check: CAST_HIT.check, file: FILE_A }],
    debtComparison: { revision: landingCommit.value, issues: [] },
  });
});

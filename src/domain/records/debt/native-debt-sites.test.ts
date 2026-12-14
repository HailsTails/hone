import { assert, describe, expect, it } from "vitest";

import type {
  AttributedCheckException,
  CheckFinding,
  NamedGovernedRun,
} from "../../finding/governance.ts";
import { createCheckEngines } from "../../language-layer/rule-content.ts";
import type {
  Case,
  Check,
  Engine,
  Pointed,
  Principle,
  Recipe,
  Rule,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { everyOk } from "../../settings/every-ok.ts";
import { createFindingCounts } from "../answering/finding-counts.ts";
import { createNativeDebtSites } from "./native-debt-sites.ts";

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
  correctUses: [
    {
      situation: "a schema proves the type",
      kind: AUTHORISED_LOCATION_KIND,
      binds: [],
    },
  ],
};

const createClockCheck = (clause: ClauseAddress): Check => ({
  name: "clock-sources",
  symptom: DATE_USED_DIRECTLY,
  page: "date-used-directly/clock-sources.md",
  clause,
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
});

const createTestBodyCheck = (clause: ClauseAddress): Check => ({
  name: "test-body",
  symptom: BRANCH_IN_A_TEST,
  page: "branch-in-a-test/test-body.md",
  clause,
  engines: [WALKER],
  forms: ["branching-with-if"],
  findingSpecifics: [],
});

const createCastCheck = (clause: ClauseAddress): Check => ({
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  clause,
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
});

const createReportCatalogue = (addresses: {
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly castExpressions: ClauseAddress;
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
    { clause: addresses.clockSources, sight: { kind: "one-symptom", symptom: DATE_USED_DIRECTLY } },
    {
      clause: addresses.testBodyLogic,
      sight: {
        kind: "symptom-by-form",
        forms: [{ form: "branching-with-if", symptom: BRANCH_IN_A_TEST }],
      },
    },
    { clause: addresses.castExpressions, sight: { kind: "one-symptom", symptom: CLAIMED_TYPE } },
  ],
  checks: [
    createClockCheck(addresses.clockSources),
    createTestBodyCheck(addresses.testBodyLogic),
    createCastCheck(addresses.castExpressions),
  ],
  namedBans: [{ outsideDependency: "lodash" }],
});

const FILE = "src/a.ts";

const OTHER_FILE = "src/b.ts";

const ESLINT_RUN: NamedGovernedRun = {
  nestedConfigurations: [],
  unprojectedFolders: [],
  mechanism: ESLINT,
  nativeExceptions: [],
  coverableKinds: ["config-override", "inline-disable"],
};

const INLINE_DISABLE = {
  ruleSet: "hone",
  kind: "inline-disable",
  mechanism: ESLINT,
  check: "claimed-type#cast-expressions",
  line: 3,
  text: "// eslint-disable-next-line x",
  reach: "one-check",
  extent: "lines",
} satisfies Omit<Extract<AttributedCheckException, { kind: "inline-disable" }>, "file">;

const CONFIG_OVERRIDE = {
  ruleSet: "hone",
  kind: "config-override",
  mechanism: ESLINT,
  check: "claimed-type#cast-expressions",
} satisfies Omit<Extract<AttributedCheckException, { kind: "config-override" }>, "file">;

const IGNORE = {
  ruleSet: "hone",
  kind: "ignore",
  mechanism: ESLINT,
  check: "claimed-type#cast-expressions",
} satisfies Omit<Extract<AttributedCheckException, { kind: "ignore" }>, "file">;

const NAMED_IGNORE = {
  ...IGNORE,
  check: "claimed-type#cast-expressions",
} satisfies Omit<Extract<AttributedCheckException, { kind: "ignore" }>, "file">;

const OPTION = {
  ruleSet: "hone",
  kind: "command-line-option",
  mechanism: ESLINT,
  check: "claimed-type#cast-expressions",
  script: "lint",
  option: "--no-inline-config",
  cause: { kind: "weakens-run" },
} satisfies Omit<Extract<AttributedCheckException, { kind: "command-line-option" }>, "location">;

const UNRUN_MECHANISM_EXCEPTION = {
  ...INLINE_DISABLE,
  mechanism: AUDIT,
} satisfies Omit<Extract<AttributedCheckException, { kind: "inline-disable" }>, "file">;

describe("createNativeDebtSites", () => {
  it("names the check and file of each exception a run's records can hold, once each, as a debt that comes from a native exception", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const aFile = createRepoPath(FILE);
    assert(aFile.outcome === "ok");

    const nativeDebtSites = createNativeDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      unrecorded: [
        { ...INLINE_DISABLE, file: aFile.value },
        { ...INLINE_DISABLE, file: aFile.value },
      ],
      runs: [ESLINT_RUN],
      counts: createFindingCounts({ findings: [] }),
    });

    expect(nativeDebtSites).toEqual({
      recordable: [
        {
          ruleSet: TOOL_RULE_SET,
          address: "claimed-type#cast-expressions",
          file: aFile.value,
          origin: "native-exception",
          findings: 0,
        },
      ],
      unrecordable: [],
    });
  });

  it("counts an exception's debt by the findings debt there would answer, the same count a finding on that check and file gets", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const aFile = createRepoPath(FILE);
    assert(aFile.outcome === "ok");

    const unrecorded: readonly AttributedCheckException[] = [
      { ...INLINE_DISABLE, file: aFile.value },
    ];
    const castLeftInTheFile: CheckFinding = {
      ruleSet: "hone",
      check: "claimed-type#cast-expressions",
      mechanism: ESLINT,
      file: aFile.value,
      anchor: { line: 9, column: 2 },
      snippet: "body as Event",
    };
    const counts = createFindingCounts({ findings: [castLeftInTheFile] });

    const sites = createNativeDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      unrecorded,
      runs: [ESLINT_RUN],
      counts,
    });

    expect(sites).toEqual({
      recordable: [
        {
          ruleSet: TOOL_RULE_SET,
          address: "claimed-type#cast-expressions",
          file: aFile.value,
          origin: "native-exception",
          findings: 1,
        },
      ],
      unrecordable: [],
    });
  });

  it("retains the projection boundary for a native exception in the nested folder", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const folder = createRepoPath("src");
    assert(folder.outcome === "ok");
    const aFile = createRepoPath(FILE);
    assert(aFile.outcome === "ok");

    const nativeDebtSites = createNativeDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      unrecorded: [{ ...INLINE_DISABLE, file: aFile.value }],
      runs: [
        {
          ...ESLINT_RUN,
          unprojectedFolders: [{ folder: folder.value, selectionFolder: folder.value }],
        },
      ],
      counts: createFindingCounts({ findings: [] }),
    });

    expect(nativeDebtSites).toEqual({
      recordable: [
        {
          ruleSet: TOOL_RULE_SET,
          address: INLINE_DISABLE.check,
          file: aFile.value,
          origin: "native-exception",
          findings: 0,
          unprojected: { mechanism: ESLINT, folder: folder.value, selectionFolder: folder.value },
        },
      ],
      unrecordable: [],
    });
  });

  it("never takes a config override for the source of a debt, though the run's records could hold it, since debt holds what is owed and an override on a clean file owes nothing", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");

    const nativeDebtSites = createNativeDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      unrecorded: [{ ...CONFIG_OVERRIDE, file: otherFile.value }],
      runs: [ESLINT_RUN],
      counts: createFindingCounts({ findings: [] }),
    });

    expect(nativeDebtSites).toEqual({
      recordable: [],
      unrecordable: [
        {
          address: "claimed-type#cast-expressions",
          file: otherFile.value,
          because: { kind: "config-override" },
        },
      ],
    });
  });

  it("keeps the cause of a script option, since the advice depends on it", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");

    const wrapped: AttributedCheckException = {
      ...OPTION,
      location: packageFile.value,
      cause: { kind: "wrapped", command: "eslint", wrapper: "env" },
    };

    const sites = createNativeDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      unrecorded: [{ ...OPTION, location: packageFile.value }, wrapped],
      runs: [ESLINT_RUN],
      counts: createFindingCounts({ findings: [] }),
    });

    expect(sites.unrecordable).toEqual([
      {
        address: "claimed-type#cast-expressions",
        file: "package.json",
        because: { kind: "command-line-option", cause: { kind: "weakens-run" } },
      },
      {
        address: "claimed-type#cast-expressions",
        file: "package.json",
        because: {
          kind: "command-line-option",
          cause: { kind: "wrapped", command: "eslint", wrapper: "env" },
        },
      },
    ]);
  });

  it("names, by its kind, each exception no record can hold, with its check address", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const packageFile = createRepoPath("package.json");
    assert(packageFile.outcome === "ok");
    const aFile = createRepoPath(FILE);
    assert(aFile.outcome === "ok");
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");

    const nativeDebtSites = createNativeDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      unrecorded: [
        { ...OPTION, location: packageFile.value },
        { ...NAMED_IGNORE, file: otherFile.value },
        { ...IGNORE, file: aFile.value },
      ],
      runs: [ESLINT_RUN],
      counts: createFindingCounts({ findings: [] }),
    });

    expect(nativeDebtSites).toEqual({
      recordable: [],
      unrecordable: [
        {
          address: "claimed-type#cast-expressions",
          file: "package.json",
          because: { kind: "command-line-option", cause: { kind: "weakens-run" } },
        },
        {
          address: "claimed-type#cast-expressions",
          file: aFile.value,
          because: { kind: "ignore" },
        },
        {
          address: "claimed-type#cast-expressions",
          file: otherFile.value,
          because: { kind: "ignore" },
        },
      ],
    });
  });

  it("names an exception of a kind the run's records do not hold by its kind, whichever kind it is", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const aFile = createRepoPath(FILE);
    assert(aFile.outcome === "ok");

    const nativeDebtSites = createNativeDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      unrecorded: [{ ...INLINE_DISABLE, file: aFile.value }],
      runs: [{ ...ESLINT_RUN, coverableKinds: [] }],
      counts: createFindingCounts({ findings: [] }),
    });

    expect(nativeDebtSites).toEqual({
      recordable: [],
      unrecordable: [
        {
          address: "claimed-type#cast-expressions",
          file: aFile.value,
          because: { kind: "inline-disable" },
        },
      ],
    });
  });

  it("names an exception of a mechanism that did not run by its kind", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const aFile = createRepoPath(FILE);
    assert(aFile.outcome === "ok");

    const nativeDebtSites = createNativeDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      unrecorded: [{ ...UNRUN_MECHANISM_EXCEPTION, file: aFile.value }],
      runs: [ESLINT_RUN],
      counts: createFindingCounts({ findings: [] }),
    });

    expect(nativeDebtSites).toEqual({
      recordable: [],
      unrecordable: [
        {
          address: "claimed-type#cast-expressions",
          file: aFile.value,
          because: { kind: "inline-disable" },
        },
      ],
    });
  });

  it("names nothing when no exception is unrecorded", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });

    const nativeDebtSites = createNativeDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      unrecorded: [],
      runs: [ESLINT_RUN],
      counts: createFindingCounts({ findings: [] }),
    });

    expect(nativeDebtSites).toEqual({ recordable: [], unrecordable: [] });
  });
});

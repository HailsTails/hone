import { assert, describe, expect, it } from "vitest";

import type { CheckFinding } from "../../finding/governance.ts";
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
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import { everyOk } from "../../settings/every-ok.ts";
import { createFindingCounts } from "../answering/finding-counts.ts";
import { createDebtSites, siteAddressText } from "./debt-sites.ts";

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

const ORDER_FILE = "src/orders/charge-order.ts";

const WEBHOOK_FILE = "src/adapters/stripe-webhook.ts";

const CLOCK_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "date-used-directly#clock-sources",
  mechanism: AUDIT,
  anchor: { line: 14, column: 0 },
  snippet: "chargedAt",
} satisfies Omit<CheckFinding, "file">;

const CAST_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "claimed-type#cast-expressions",
  mechanism: ESLINT,
  anchor: { line: 4, column: 9 },
  snippet: "body as Event",
} satisfies Omit<CheckFinding, "file">;

const UNCATALOGUED_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "unknown-symptom#nowhere",
  mechanism: AUDIT,
  anchor: { line: 1, column: 0 },
  snippet: "x",
} satisfies Omit<CheckFinding, "file">;

const WALKER_RUN = {
  mechanism: AUDIT,
  nativeExceptions: [],
  coverableKinds: [],
  nestedConfigurations: [],
  unprojectedFolders: [],
};

const ESLINT_RUN = { ...WALKER_RUN, mechanism: ESLINT };

describe("the findings no debt can be written for", () => {
  it("names an unregistered finding by its check address", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings: [
        { ...UNCATALOGUED_FINDING, file: orderFile.value },
        { ...CLOCK_FINDING, file: orderFile.value },
      ],
      runs: [WALKER_RUN, ESLINT_RUN],
      counts: createFindingCounts({
        findings: [
          { ...UNCATALOGUED_FINDING, file: orderFile.value },
          { ...CLOCK_FINDING, file: orderFile.value },
        ],
      }),
    });

    expect(sites.unrecordable).toEqual([
      { address: "unknown-symptom#nowhere", file: orderFile.value, because: { kind: "no-check" } },
    ]);
  });

  it("names an unregistered check of a known symptom", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings: [{ ...CAST_FINDING, file: webhookFile.value, check: "claimed-type#no-such-check" }],
      runs: [WALKER_RUN, ESLINT_RUN],
      counts: createFindingCounts({
        findings: [
          { ...CAST_FINDING, file: webhookFile.value, check: "claimed-type#no-such-check" },
        ],
      }),
    });

    expect(sites.unrecordable).toEqual([
      {
        address: "claimed-type#no-such-check",
        file: webhookFile.value,
        because: { kind: "no-check" },
      },
    ]);
  });

  it("names a finding whose named check is not run by the engine that raised it", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings: [
        {
          ...CLOCK_FINDING,
          file: orderFile.value,
          mechanism: ESLINT,
          check: "date-used-directly#clock-sources",
        },
      ],
      runs: [WALKER_RUN, ESLINT_RUN],
      counts: createFindingCounts({ findings: [{ ...CLOCK_FINDING, file: orderFile.value }] }),
    });

    expect(sites.unrecordable).toEqual([
      {
        address: "date-used-directly#clock-sources",
        file: orderFile.value,
        because: { kind: "no-check" },
      },
    ]);
  });

  it("names each unrecordable check and file once", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings: [
        { ...UNCATALOGUED_FINDING, file: orderFile.value },
        { ...UNCATALOGUED_FINDING, file: orderFile.value, anchor: { line: 9, column: 1 } },
      ],
      runs: [WALKER_RUN, ESLINT_RUN],
      counts: createFindingCounts({
        findings: [
          { ...UNCATALOGUED_FINDING, file: orderFile.value },
          { ...UNCATALOGUED_FINDING, file: orderFile.value, anchor: { line: 9, column: 1 } },
        ],
      }),
    });

    expect(sites.unrecordable).toEqual([
      { address: "unknown-symptom#nowhere", file: orderFile.value, because: { kind: "no-check" } },
    ]);
  });
});

describe("the debt a run's unanswered findings call for", () => {
  it("cannot record a finding when only another engine has a run result", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const debtSites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings: [{ ...CLOCK_FINDING, file: orderFile.value }],
      runs: [ESLINT_RUN],
      counts: createFindingCounts({ findings: [{ ...CLOCK_FINDING, file: orderFile.value }] }),
    });

    expect(debtSites).toEqual({
      recordable: [],
      unrecordable: [
        {
          address: "date-used-directly#clock-sources",
          file: orderFile.value,
          because: { kind: "no-run" },
        },
      ],
    });
  });

  it("names a finding by its symptom and the check that found it", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings: [{ ...CLOCK_FINDING, file: orderFile.value }],
      runs: [WALKER_RUN],
      counts: createFindingCounts({ findings: [{ ...CLOCK_FINDING, file: orderFile.value }] }),
    });

    expect(sites.recordable).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: "date-used-directly#clock-sources",
        file: orderFile.value,
        origin: "finding",
        findings: 1,
      },
    ]);
  });

  it("names a team check's finding with the team's rule set", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");
    const clockSources = createClauseAddress("CD-17#clock-sources");
    assert(clockSources.outcome === "ok");
    const clockCheck = createClockCheck(clockSources.value);
    const acme = { name: name.value };

    const teamSymptom: Symptom = { ...DATE_USED_DIRECTLY, ruleSet: acme };

    const sites = createDebtSites({
      engines: createCheckEngines({
        catalogues: [{ checks: [{ ...clockCheck, symptom: teamSymptom }] }],
      }),
      findings: [{ ...CLOCK_FINDING, file: orderFile.value, ruleSet: acme }],
      runs: [WALKER_RUN],
      counts: createFindingCounts({ findings: [{ ...CLOCK_FINDING, file: orderFile.value }] }),
    });

    expect(sites.recordable).toEqual([
      {
        ruleSet: acme,
        address: "date-used-directly#clock-sources",
        file: orderFile.value,
        origin: "finding",
        findings: 1,
      },
    ]);
  });

  it("marks a finding outside the projection when its engine names the folder", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const adaptersFolder = createRepoPath("src/adapters");
    assert(adaptersFolder.outcome === "ok");
    const srcFolder = createRepoPath("src");
    assert(srcFolder.outcome === "ok");
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const unprojected = { folder: adaptersFolder.value, selectionFolder: srcFolder.value };
    const findings: readonly CheckFinding[] = [
      { ...CAST_FINDING, file: webhookFile.value },
      { ...CLOCK_FINDING, file: orderFile.value },
    ];

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings,
      runs: [
        WALKER_RUN,
        {
          mechanism: CAST_FINDING.mechanism,
          nativeExceptions: [],
          coverableKinds: [],
          nestedConfigurations: [unprojected.selectionFolder],
          unprojectedFolders: [unprojected],
        },
      ],
      counts: createFindingCounts({ findings }),
    });

    expect(sites.recordable[0]).toEqual({
      ruleSet: TOOL_RULE_SET,
      address: "claimed-type#cast-expressions",
      file: webhookFile.value,
      origin: "finding",
      findings: 1,
      unprojected: { ...unprojected, mechanism: CAST_FINDING.mechanism },
    });
  });

  it("leaves a finding unmarked when its engine does not name the folder", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const adaptersFolder = createRepoPath("src/adapters");
    assert(adaptersFolder.outcome === "ok");
    const srcFolder = createRepoPath("src");
    assert(srcFolder.outcome === "ok");
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const unprojected = { folder: adaptersFolder.value, selectionFolder: srcFolder.value };
    const findings: readonly CheckFinding[] = [
      { ...CAST_FINDING, file: webhookFile.value },
      { ...CLOCK_FINDING, file: orderFile.value },
    ];

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings,
      runs: [
        WALKER_RUN,
        {
          mechanism: CAST_FINDING.mechanism,
          nativeExceptions: [],
          coverableKinds: [],
          nestedConfigurations: [unprojected.selectionFolder],
          unprojectedFolders: [unprojected],
        },
      ],
      counts: createFindingCounts({ findings }),
    });

    expect(sites.recordable[1]).toEqual({
      ruleSet: TOOL_RULE_SET,
      address: "date-used-directly#clock-sources",
      file: orderFile.value,
      origin: "finding",
      findings: 1,
    });
  });

  it("writes a team site's address after its rule set, and Hone's as it is", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const name = createRuleSetName("acme");
    assert(name.outcome === "ok");

    const addresses = [
      siteAddressText({
        site: { ruleSet: { name: name.value }, address: "a#b", file: orderFile.value },
      }),
      siteAddressText({ site: { ruleSet: TOOL_RULE_SET, address: "a#b", file: orderFile.value } }),
      siteAddressText({ site: { address: "a#b", file: orderFile.value } }),
    ];

    expect(addresses).toEqual(["acme/a#b", "a#b", "a#b"]);
  });

  it("names the reported check even when another check could explain the symptom", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const finding: CheckFinding = {
      ...CLOCK_FINDING,
      file: orderFile.value,
      check: "date-used-directly#clock-sources",
    };

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings: [finding],
      runs: [WALKER_RUN, ESLINT_RUN],
      counts: createFindingCounts({ findings: [finding] }),
    });

    expect(sites.recordable).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: "date-used-directly#clock-sources",
        file: orderFile.value,
        origin: "finding",
        findings: 1,
      },
    ]);
  });

  it("writes no debt when the finding’s check is absent from the catalogue", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [{ checks: [] }] }),
      findings: [{ ...CLOCK_FINDING, file: orderFile.value }],
      runs: [WALKER_RUN, ESLINT_RUN],
      counts: createFindingCounts({ findings: [{ ...CLOCK_FINDING, file: orderFile.value }] }),
    });

    expect(sites.recordable).toEqual([]);
  });

  it("lists each symptom, check and file once with the number of its findings, ordered by file then address", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const webhookFile = createRepoPath(WEBHOOK_FILE);
    assert(webhookFile.outcome === "ok");

    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      runs: [WALKER_RUN, ESLINT_RUN],
      findings: [
        { ...CLOCK_FINDING, file: orderFile.value },
        { ...CAST_FINDING, file: webhookFile.value },
        { ...CLOCK_FINDING, file: orderFile.value, anchor: { line: 20, column: 4 } },
      ],
      counts: createFindingCounts({
        findings: [
          { ...CLOCK_FINDING, file: orderFile.value },
          { ...CAST_FINDING, file: webhookFile.value },
          { ...CLOCK_FINDING, file: orderFile.value, anchor: { line: 20, column: 4 } },
        ],
      }),
    });

    expect(sites.recordable).toEqual([
      {
        ruleSet: TOOL_RULE_SET,
        address: "claimed-type#cast-expressions",
        file: webhookFile.value,
        origin: "finding",
        findings: 1,
      },
      {
        ruleSet: TOOL_RULE_SET,
        address: "date-used-directly#clock-sources",
        file: orderFile.value,
        origin: "finding",
        findings: 2,
      },
    ]);
  });

  it("counts a site by the findings debt there would answer, among them findings another record answers beside debt", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const findings: readonly CheckFinding[] = [{ ...CLOCK_FINDING, file: orderFile.value }];
    const answeredBesideDebt: CheckFinding = {
      ...CLOCK_FINDING,
      file: orderFile.value,
      anchor: { line: 30, column: 2 },
    };
    const counts = createFindingCounts({
      findings: [{ ...CLOCK_FINDING, file: orderFile.value }, answeredBesideDebt],
    });

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      findings,
      runs: [WALKER_RUN],
      counts,
    });

    expect(sites).toEqual({
      recordable: [
        {
          ruleSet: TOOL_RULE_SET,
          address: "date-used-directly#clock-sources",
          file: orderFile.value,
          origin: "finding",
          findings: 2,
        },
      ],
      unrecordable: [],
    });
  });

  it("skips findings whose checks are unregistered", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const catalogue = createReportCatalogue({ clockSources, testBodyLogic, castExpressions });
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const sites = createDebtSites({
      engines: createCheckEngines({ catalogues: [catalogue] }),
      runs: [WALKER_RUN, ESLINT_RUN],
      findings: [
        { ...UNCATALOGUED_FINDING, file: orderFile.value },
        { ...CLOCK_FINDING, file: orderFile.value, check: "branch-in-a-test#unregistered" },
      ],
      counts: createFindingCounts({
        findings: [
          { ...UNCATALOGUED_FINDING, file: orderFile.value },
          { ...CLOCK_FINDING, file: orderFile.value, check: "branch-in-a-test#unregistered" },
        ],
      }),
    });

    expect(sites.recordable).toEqual([]);
  });
});

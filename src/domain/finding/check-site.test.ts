import { assert, describe, expect, it } from "vitest";

import { createCheckEngines, type HeldCheck } from "../language-layer/rule-content.ts";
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
} from "../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../repository/repo-path.ts";
import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createClauseAddress } from "../rule-set/create-clause-address.ts";
import { everyOk } from "../settings/every-ok.ts";
import {
  checkSiteText,
  findingSiteOf,
  locateRenderedFinding,
  nativeSitesOf,
} from "./check-site.ts";
import type { CheckFinding } from "./governance.ts";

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

const CLOCK_CHECK = {
  name: "clock-sources",
  symptom: DATE_USED_DIRECTLY,
  page: "date-used-directly/clock-sources.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const TEST_BODY_CHECK = {
  name: "test-body",
  symptom: BRANCH_IN_A_TEST,
  page: "branch-in-a-test/test-body.md",
  engines: [WALKER],
  forms: ["branching-with-if"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const CAST_CHECK = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/cast-expressions.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const ANGLE_BRACKETS_CHECK = {
  name: "angle-brackets",
  symptom: CLAIMED_TYPE,
  page: "claimed-type/angle-brackets.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createReportFixtures = (addresses: {
  readonly clockSources: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly castExpressions: ClauseAddress;
}) => {
  const clockCheck: Check = { ...CLOCK_CHECK, clause: addresses.clockSources };
  const testBodyCheck: Check = { ...TEST_BODY_CHECK, clause: addresses.testBodyLogic };
  const castCheck: Check = { ...CAST_CHECK, clause: addresses.castExpressions };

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
    recordKinds: [AUTHORISED_LOCATION_KIND, DEBT_KIND],
    symptoms: [DATE_USED_DIRECTLY, BRANCH_IN_A_TEST, CLAIMED_TYPE],
    clauses: [
      {
        clause: addresses.clockSources,
        sight: { kind: "one-symptom", symptom: DATE_USED_DIRECTLY },
      },
      {
        clause: addresses.testBodyLogic,
        sight: {
          kind: "symptom-by-form",
          forms: [{ form: "branching-with-if", symptom: BRANCH_IN_A_TEST }],
        },
      },
      { clause: addresses.castExpressions, sight: { kind: "one-symptom", symptom: CLAIMED_TYPE } },
    ],
    checks: [clockCheck, testBodyCheck, castCheck],
    namedBans: [{ outsideDependency: "lodash" }],
  };

  const angleBracketsCheck: Check = {
    ...ANGLE_BRACKETS_CHECK,
    clause: addresses.castExpressions,
  };

  const twoCastChecks: SymptomCatalogue = {
    ...reportCatalogue,
    checks: [...reportCatalogue.checks, angleBracketsCheck],
  };

  return {
    clockCheck,
    testBodyCheck,
    castCheck,
    reportCatalogue,
    angleBracketsCheck,
    twoCastChecks,
  };
};

const FILE = "src/orders/charge-order.ts";

const CLOCK_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "date-used-directly#clock-sources",
  mechanism: AUDIT,
  anchor: { line: 14, column: 0 },
  snippet: "clock.now()",
} satisfies Omit<CheckFinding, "file">;

const BRANCH_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "branch-in-a-test#test-body",
  mechanism: AUDIT,
  anchor: { line: 22, column: 2 },
  snippet: "if (result.ok) {",
  remedy: { fix: "write one test per case", form: "branching-with-if" },
} satisfies Omit<CheckFinding, "file">;

const UNFORMED_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "branch-in-a-test#missing",
  mechanism: AUDIT,
  anchor: { line: 22, column: 2 },
  snippet: "if (result.ok) {",
} satisfies Omit<CheckFinding, "file">;

const TEAM_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "outside-import-past-a-boundary#no-moment",
  mechanism: ESLINT,
  anchor: { line: 1, column: 0 },
  snippet: "moment()",
} satisfies Omit<CheckFinding, "file">;

const CAST_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "claimed-type#cast-expressions",
  mechanism: ESLINT,
  anchor: { line: 3, column: 4 },
  snippet: "<A>b",
} satisfies Omit<CheckFinding, "file">;

describe("findingSiteOf, a finding that names its check", () => {
  it("names that check, not the first check of the symptom", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const site = findingSiteOf({
      engines: createCheckEngines({ catalogues: [fixtures.twoCastChecks] }),
      finding: { ...CAST_FINDING, check: "claimed-type#angle-brackets" },
    });

    expect(site).toEqual({
      sited: "check",
      check: fixtures.angleBracketsCheck,
      mechanism: ESLINT,
    });
  });

  it("names the address and mechanism when the catalogue has no such check", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const site = findingSiteOf({
      engines: createCheckEngines({ catalogues: [fixtures.twoCastChecks] }),
      finding: { ...CAST_FINDING, check: "claimed-type#loops" },
    });

    expect(site).toEqual({
      sited: "unchecked-check",
      address: "claimed-type#loops",
      mechanism: ESLINT,
    });
  });
});

describe("nativeSitesOf, an exception that names its check", () => {
  it("names only that check", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const sites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [fixtures.twoCastChecks] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        file: file.value,
        mechanism: ESLINT,
        check: "claimed-type#angle-brackets",
      },
    });

    expect(sites).toEqual([
      {
        sited: "check",
        check: fixtures.angleBracketsCheck,
        mechanism: ESLINT,
      },
    ]);
  });

  it("limits an exception to its named check when another check shares its symptom", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const sites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [fixtures.twoCastChecks] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "claimed-type#cast-expressions",
        file: file.value,
        mechanism: ESLINT,
      },
    });

    expect(sites).toEqual([
      {
        sited: "check",
        check: fixtures.castCheck,
        mechanism: ESLINT,
      },
    ]);
  });

  it("names the address and mechanism when the catalogue has no such check", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const sites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [fixtures.twoCastChecks] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        file: file.value,
        mechanism: ESLINT,
        check: "claimed-type#loops",
      },
    });

    expect(sites).toEqual([
      { sited: "unchecked-check", address: "claimed-type#loops", mechanism: ESLINT },
    ]);
  });
});

describe("findingSiteOf", () => {
  it("names the check and engine that saw a finding", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const site = findingSiteOf({
      engines: createCheckEngines({ catalogues: [fixtures.reportCatalogue] }),
      finding: CLOCK_FINDING,
    });

    expect(site).toEqual({
      sited: "check",
      check: fixtures.clockCheck,
      mechanism: AUDIT,
    });
  });

  it("names the selected check when the finding carries a remedy", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const site = findingSiteOf({
      engines: createCheckEngines({ catalogues: [fixtures.reportCatalogue] }),
      finding: BRANCH_FINDING,
    });

    expect(site).toEqual({
      sited: "check",
      check: fixtures.testBodyCheck,
      mechanism: AUDIT,
    });
  });

  it("names the unregistered check on a known symptom", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const site = findingSiteOf({
      engines: createCheckEngines({ catalogues: [fixtures.reportCatalogue] }),
      finding: UNFORMED_FINDING,
    });

    expect(site).toEqual({
      sited: "unchecked-check",
      address: "branch-in-a-test#missing",
      mechanism: AUDIT,
    });
  });

  it("names the address and mechanism of a finding the catalogue has no check for", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const site = findingSiteOf({
      engines: createCheckEngines({ catalogues: [fixtures.reportCatalogue] }),
      finding: TEAM_FINDING,
    });

    expect(site).toEqual({
      sited: "unchecked-check",
      address: "outside-import-past-a-boundary#no-moment",
      mechanism: ESLINT,
    });
  });

  it("names the address and mechanism when the check runs on another engine", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const site = findingSiteOf({
      engines: createCheckEngines({ catalogues: [fixtures.reportCatalogue] }),
      finding: { ...CLOCK_FINDING, mechanism: ESLINT },
    });

    expect(site).toEqual({
      sited: "unchecked-check",
      address: "date-used-directly#clock-sources",
      mechanism: ESLINT,
    });
  });
});

describe("nativeSitesOf", () => {
  it("names the check on the suppressing engine", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const sites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [fixtures.reportCatalogue] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "claimed-type#cast-expressions",
        file: file.value,
        mechanism: ESLINT,
      },
    });

    expect(sites).toEqual([
      {
        sited: "check",
        check: fixtures.castCheck,
        mechanism: ESLINT,
      },
    ]);
  });

  it("names the address and mechanism when the exception is unregistered", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");

    const sites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [fixtures.reportCatalogue] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "outside-import-past-a-boundary#no-moment",
        file: file.value,
        mechanism: ESLINT,
      },
    });

    expect(sites).toEqual([
      {
        sited: "unchecked-check",
        address: "outside-import-past-a-boundary#no-moment",
        mechanism: ESLINT,
      },
    ]);
  });
});

describe("checkSiteText", () => {
  it("prints a check's address and its engine's name", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });

    const text = checkSiteText({
      site: {
        sited: "check",
        check: fixtures.testBodyCheck,
        mechanism: AUDIT,
      },
    });

    expect(text).toBe("branch-in-a-test#test-body walker");
  });

  it("prints the address and mechanism of an unregistered check", () => {
    const text = checkSiteText({
      site: {
        sited: "unchecked-check",
        address: "outside-import-past-a-boundary#no-moment",
        mechanism: ESLINT,
      },
    });

    expect(text).toBe("outside-import-past-a-boundary#no-moment eslint");
  });
});

describe("locateRenderedFinding", () => {
  it("sites a finding at the held check its engine runs and keeps an unbound engine's finding unchecked", () => {
    const loops: HeldCheck<"title"> = {
      name: "loops",
      symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
      page: "loop-keyword/loops.md",
      forms: [],
      findingSpecifics: [],
      engines: [{ name: "walker" }],
      heldSymptom: { title: "Loop keyword" },
    };
    const engines = createCheckEngines({ catalogues: [{ checks: [loops] }] });

    const bound = locateRenderedFinding({
      finding: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops", mechanism: "walker" },
      engines,
    });
    const unbound = locateRenderedFinding({
      finding: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops", mechanism: "eslint" },
      engines,
    });

    expect([bound, unbound]).toEqual([
      {
        site: { sited: "check", check: loops, mechanism: "walker" },
        check: { outcome: "ok", value: loops },
      },
      {
        site: { sited: "unchecked-check", address: "loop-keyword#loops", mechanism: "eslint" },
        check: {
          outcome: "failed",
          error: {
            kind: "engine-unbound",
            observed: { ruleSet: TOOL_RULE_SET, check: "loop-keyword#loops", engine: "eslint" },
          },
        },
      },
    ]);
  });
});

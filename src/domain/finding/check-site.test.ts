import { assert, describe, expect, it } from "vitest";

import { createCheckEngines } from "../language-layer/rule-content.ts";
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
} from "../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../repository/repo-path.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { clauseIdOf } from "../rule-set/clause-id-of.ts";
import { disciplineIdOf } from "../rule-set/discipline-id-of.ts";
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

const CHECKS_PAGE = "node_modules/@hailstails/hone/rules/CD-27/CHECKS.md";

const TESTS_ARE_OURS: Principle = { name: "tests-are-ours", title: "Tests are ours" };

const AT_A_BOUNDARY: Principle = {
  name: "external-behaviour-sits-at-a-boundary",
  title: "External behaviour sits at a boundary",
};

const ONE_PLACE_DECIDES: Principle = { name: "one-place-decides", title: "One place decides" };

const NO_HIDDEN_EFFECTS: Principle = { name: "no-hidden-effects", title: "No hidden effects" };

const PORTS_DECLARED_INSIDE: Rule = {
  name: "ports-declared-inside",
  title: "Ports declared inside",
  principle: AT_A_BOUNDARY,
  standing: "accepted",
};

const WRITTEN_OUT_ANSWERS: Rule = {
  name: "written-out-answers",
  title: "Written-out answers",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DOER_OR_ORCHESTRATOR: Rule = {
  name: "doer-or-orchestrator",
  title: "Doer or orchestrator",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const STRAIGHT_THROUGH_TESTS: Rule = {
  name: "straight-through-tests",
  title: "Straight-through tests",
  principle: TESTS_ARE_OURS,
  standing: "accepted",
};

const DECLARED_NOT_ASSERTED: Rule = {
  name: "declared-not-asserted",
  title: "Declared, not asserted",
  principle: ONE_PLACE_DECIDES,
  standing: "accepted",
};

const NEEDS_THE_CURRENT_TIME: Case = {
  name: "needs-the-current-time-a-random-value-a-new-id-or-an-outside-ordering",
  title: "Needs the current time, a random value, a new id or an outside ordering",
  standing: "accepted",
  owes: [{ kind: "principle", principle: AT_A_BOUNDARY }],
};

const DOES_ONE_JOB: Case = {
  name: "does-one-job",
  title: "Does one job",
  standing: "accepted",
  owes: [{ kind: "principle", principle: ONE_PLACE_DECIDES }],
};

const CHECKS_A_VALUE: Case = {
  name: "checks-a-value-that-may-be-one-of-several-outcomes",
  title: "Checks a value that may be one of several outcomes",
  standing: "accepted",
  owes: [{ kind: "principle", principle: TESTS_ARE_OURS }],
};

const OWED_DECLARED_NOT_ASSERTED: Pointed = { kind: "rule", rule: DECLARED_NOT_ASSERTED };

const GIVES_A_VALUE_ITS_TYPE: Case = {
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
  symptom: DATE_USED_DIRECTLY,
  page: "date-used-directly/clock-sources.md",
  clause: CLOCK_SOURCES,
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
};

const TEST_BODY_CHECK: Check = {
  name: "test-body",
  symptom: BRANCH_IN_A_TEST,
  page: "branch-in-a-test/test-body.md",
  clause: TEST_BODY_LOGIC,
  engines: [WALKER],
  forms: ["branching-with-if"],
  findingSpecifics: [],
};

const CAST_CHECK: Check = {
  name: "cast-expressions",
  symptom: CLAIMED_TYPE,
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
    { clause: CLOCK_SOURCES, sight: { kind: "one-symptom", symptom: DATE_USED_DIRECTLY } },
    {
      clause: TEST_BODY_LOGIC,
      sight: {
        kind: "symptom-by-form",
        forms: [{ form: "branching-with-if", symptom: BRANCH_IN_A_TEST }],
      },
    },
    { clause: CAST_EXPRESSIONS, sight: { kind: "one-symptom", symptom: CLAIMED_TYPE } },
  ],
  checks: [CLOCK_CHECK, TEST_BODY_CHECK, CAST_CHECK],
  namedBans: [{ outsideDependency: "lodash" }],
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

const ANGLE_BRACKETS_CHECK: Check = {
  name: "angle-brackets",
  symptom: CAST_CHECK.symptom,
  page: "claimed-type/angle-brackets.md",
  clause: CAST_EXPRESSIONS,
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const TWO_CAST_CHECKS: SymptomCatalogue = {
  ...REPORT_CATALOGUE,
  checks: [...REPORT_CATALOGUE.checks, ANGLE_BRACKETS_CHECK],
};

const CAST_FINDING = {
  ruleSet: TOOL_RULE_SET,
  check: "claimed-type#cast-expressions",
  mechanism: ESLINT,
  anchor: { line: 3, column: 4 },
  snippet: "<A>b",
} satisfies Omit<CheckFinding, "file">;

describe("findingSiteOf, a finding that names its check", () => {
  it("names that check, not the first check of the symptom", () => {
    const findingSite = findingSiteOf({
      engines: createCheckEngines({ catalogues: [TWO_CAST_CHECKS] }),
      finding: { ...CAST_FINDING, check: "claimed-type#angle-brackets" },
    });

    expect(findingSite).toEqual({
      sited: "check",
      address: {
        name: "angle-brackets",
        symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
      },
      mechanism: ESLINT,
    });
  });

  it("names the address and mechanism when the catalogue has no such check", () => {
    const findingSite = findingSiteOf({
      engines: createCheckEngines({ catalogues: [TWO_CAST_CHECKS] }),
      finding: { ...CAST_FINDING, check: "claimed-type#loops" },
    });

    expect(findingSite).toEqual({
      sited: "unchecked-check",
      address: "claimed-type#loops",
      mechanism: ESLINT,
    });
  });
});

describe("nativeSitesOf, an exception that names its check", () => {
  it("names only that check", () => {
    const chargeOrderFile = createRepoPath(FILE);
    assert(chargeOrderFile.outcome === "ok");

    const nativeSites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [TWO_CAST_CHECKS] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        file: chargeOrderFile.value,
        mechanism: ESLINT,
        check: "claimed-type#angle-brackets",
      },
    });

    expect(nativeSites).toEqual([
      {
        sited: "check",
        address: {
          name: "angle-brackets",
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        },
        mechanism: ESLINT,
      },
    ]);
  });

  it("limits an exception to its named check when another check shares its symptom", () => {
    const chargeOrderFile = createRepoPath(FILE);
    assert(chargeOrderFile.outcome === "ok");

    const nativeSites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [TWO_CAST_CHECKS] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "claimed-type#cast-expressions",
        file: chargeOrderFile.value,
        mechanism: ESLINT,
      },
    });

    expect(nativeSites).toEqual([
      {
        sited: "check",
        address: {
          name: "cast-expressions",
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        },
        mechanism: ESLINT,
      },
    ]);
  });

  it("names the address and mechanism when the catalogue has no such check", () => {
    const chargeOrderFile = createRepoPath(FILE);
    assert(chargeOrderFile.outcome === "ok");

    const nativeSites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [TWO_CAST_CHECKS] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        file: chargeOrderFile.value,
        mechanism: ESLINT,
        check: "claimed-type#loops",
      },
    });

    expect(nativeSites).toEqual([
      { sited: "unchecked-check", address: "claimed-type#loops", mechanism: ESLINT },
    ]);
  });
});

describe("findingSiteOf", () => {
  it("names the check and engine that saw a finding", () => {
    const findingSite = findingSiteOf({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      finding: { ...CLOCK_FINDING },
    });

    expect(findingSite).toEqual({
      sited: "check",
      address: {
        name: "clock-sources",
        symptom: { ruleSet: TOOL_RULE_SET, name: "date-used-directly" },
      },
      mechanism: AUDIT,
    });
  });

  it("names the selected check when the finding carries a remedy", () => {
    const findingSite = findingSiteOf({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      finding: { ...BRANCH_FINDING },
    });

    expect(findingSite).toEqual({
      sited: "check",
      address: { name: "test-body", symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" } },
      mechanism: AUDIT,
    });
  });

  it("names the unregistered check on a known symptom", () => {
    const findingSite = findingSiteOf({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      finding: { ...UNFORMED_FINDING },
    });

    expect(findingSite).toEqual({
      sited: "unchecked-check",
      address: "branch-in-a-test#missing",
      mechanism: AUDIT,
    });
  });

  it("names the address and mechanism of a finding the catalogue has no check for", () => {
    const findingSite = findingSiteOf({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      finding: { ...TEAM_FINDING },
    });

    expect(findingSite).toEqual({
      sited: "unchecked-check",
      address: "outside-import-past-a-boundary#no-moment",
      mechanism: ESLINT,
    });
  });

  it("names the address and mechanism when the check runs on another engine", () => {
    const findingSite = findingSiteOf({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      finding: { ...CLOCK_FINDING, mechanism: ESLINT },
    });

    expect(findingSite).toEqual({
      sited: "unchecked-check",
      address: "date-used-directly#clock-sources",
      mechanism: ESLINT,
    });
  });
});

describe("nativeSitesOf", () => {
  it("names the check on the suppressing engine", () => {
    const chargeOrderFile = createRepoPath(FILE);
    assert(chargeOrderFile.outcome === "ok");

    const nativeSites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "claimed-type#cast-expressions",
        file: chargeOrderFile.value,
        mechanism: ESLINT,
      },
    });

    expect(nativeSites).toEqual([
      {
        sited: "check",
        address: {
          name: "cast-expressions",
          symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
        },
        mechanism: ESLINT,
      },
    ]);
  });

  it("names the address and mechanism when the exception is unregistered", () => {
    const chargeOrderFile = createRepoPath(FILE);
    assert(chargeOrderFile.outcome === "ok");

    const nativeSites = nativeSitesOf({
      engines: createCheckEngines({ catalogues: [REPORT_CATALOGUE] }),
      exception: {
        ruleSet: "hone",
        kind: "ignore",
        check: "outside-import-past-a-boundary#no-moment",
        file: chargeOrderFile.value,
        mechanism: ESLINT,
      },
    });

    expect(nativeSites).toEqual([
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
    const siteText = checkSiteText({
      site: {
        sited: "check",
        address: {
          name: "test-body",
          symptom: { ruleSet: TOOL_RULE_SET, name: "branch-in-a-test" },
        },
        mechanism: AUDIT,
      },
    });

    expect(siteText).toBe("branch-in-a-test#test-body walker");
  });

  it("prints the address and mechanism of an unregistered check", () => {
    const siteText = checkSiteText({
      site: {
        sited: "unchecked-check",
        address: "outside-import-past-a-boundary#no-moment",
        mechanism: ESLINT,
      },
    });

    expect(siteText).toBe("outside-import-past-a-boundary#no-moment eslint");
  });
});

describe("locateRenderedFinding", () => {
  it("sites a finding at the check its engine runs and keeps an unbound engine's finding unchecked", () => {
    const engines = createCheckEngines({
      catalogues: [
        {
          checks: [
            {
              name: "loops",
              symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
              page: "loop-keyword/loops.md",
              forms: [],
              findingSpecifics: [],
              engines: [{ name: "walker" }],
            },
          ],
        },
      ],
    });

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
        site: {
          sited: "check",
          address: { name: "loops", symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" } },
          mechanism: "walker",
        },
        check: {
          outcome: "ok",
          value: {
            name: "loops",
            symptom: { ruleSet: TOOL_RULE_SET, name: "loop-keyword" },
            page: "loop-keyword/loops.md",
            forms: [],
            findingSpecifics: [],
            engines: [{ name: "walker" }],
          },
        },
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

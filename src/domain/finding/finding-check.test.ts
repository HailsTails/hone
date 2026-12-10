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
import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createClauseAddress } from "../rule-set/create-clause-address.ts";
import { everyOk } from "../settings/every-ok.ts";
import { resolveObservedCheck } from "./finding-check.ts";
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

const createFinding = (
  request: Pick<CheckFinding, "check" | "mechanism" | "remedy">,
): Omit<CheckFinding, "file"> => ({
  ruleSet: TOOL_RULE_SET,
  anchor: { line: 3, column: 4 },
  snippet: "snippet",
  ...request,
});

const BRANCH_REMEDY: CheckFinding["remedy"] = {
  fix: "write one test per case",
  form: "branching-with-if",
};

describe("resolveObservedCheck", () => {
  it("a finding naming a check its engine measures resolves to that check", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const engines = createCheckEngines({ catalogues: [fixtures.reportCatalogue] });
    const finding = createFinding({ check: "claimed-type#cast-expressions", mechanism: ESLINT });

    const found = resolveObservedCheck({ engines, observation: finding });

    expect(found).toEqual({ outcome: "ok", value: fixtures.castCheck });
  });

  it("a finding naming one of two checks of a symptom resolves to the one it names", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const engines = createCheckEngines({ catalogues: [fixtures.twoCastChecks] });
    const finding = createFinding({ check: "claimed-type#angle-brackets", mechanism: ESLINT });

    const found = resolveObservedCheck({ engines, observation: finding });

    expect(found).toEqual({ outcome: "ok", value: fixtures.angleBracketsCheck });
  });

  it("a Walker finding with a named check resolves to its catalogue entry", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const engines = createCheckEngines({ catalogues: [fixtures.reportCatalogue] });
    const finding = createFinding({ check: "date-used-directly#clock-sources", mechanism: AUDIT });

    const found = resolveObservedCheck({ engines, observation: finding });

    expect(found).toEqual({ outcome: "ok", value: fixtures.clockCheck });
  });

  it("a finding with a remedy resolves by its check address", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const engines = createCheckEngines({ catalogues: [fixtures.reportCatalogue] });
    const finding = createFinding({
      remedy: BRANCH_REMEDY,
      check: "branch-in-a-test#test-body",
      mechanism: AUDIT,
    });

    const found = resolveObservedCheck({ engines, observation: finding });

    expect(found).toEqual({ outcome: "ok", value: fixtures.testBodyCheck });
  });

  it.each([
    {
      name: "a finding naming a check its engine does not measure names its engine unbound",
      finding: createFinding({
        mechanism: AUDIT,
        check: "claimed-type#cast-expressions",
      }),
      resolved: {
        outcome: "failed",
        error: {
          kind: "engine-unbound",
          observed: {
            ruleSet: TOOL_RULE_SET,
            check: "claimed-type#cast-expressions",
            engine: AUDIT,
          },
        },
      },
    },
    {
      name: "a finding naming an unregistered check names the check unheld",
      finding: createFinding({
        mechanism: ESLINT,
        check: "claimed-type#loops",
      }),
      resolved: {
        outcome: "failed",
        error: {
          kind: "check-unheld",
          observed: { ruleSet: TOOL_RULE_SET, check: "claimed-type#loops", engine: ESLINT },
        },
      },
    },
    {
      name: "a finding naming a missing check for a known symptom names the check unheld",
      finding: createFinding({ check: "branch-in-a-test#missing", mechanism: AUDIT }),
      resolved: {
        outcome: "failed",
        error: {
          kind: "check-unheld",
          observed: { ruleSet: TOOL_RULE_SET, check: "branch-in-a-test#missing", engine: AUDIT },
        },
      },
    },
    {
      name: "a finding from the wrong engine names its engine unbound, not resolving by its symptom alone",
      finding: createFinding({ check: "date-used-directly#clock-sources", mechanism: ESLINT }),
      resolved: {
        outcome: "failed",
        error: {
          kind: "engine-unbound",
          observed: {
            ruleSet: TOOL_RULE_SET,
            check: "date-used-directly#clock-sources",
            engine: ESLINT,
          },
        },
      },
    },
  ])("$name", ({ finding, resolved }) => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const engines = createCheckEngines({ catalogues: [fixtures.reportCatalogue] });

    const found = resolveObservedCheck({ engines, observation: finding });

    expect(found).toEqual(resolved);
  });

  it("a missing check is named unheld, not resolved to another check of the same symptom", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const engines = createCheckEngines({ catalogues: [fixtures.twoCastChecks] });
    const finding = createFinding({ check: "claimed-type#unknown", mechanism: ESLINT });

    const found = resolveObservedCheck({ engines, observation: finding });

    expect(found).toEqual({
      outcome: "failed",
      error: {
        kind: "check-unheld",
        observed: { ruleSet: TOOL_RULE_SET, check: "claimed-type#unknown", engine: ESLINT },
      },
    });
  });

  it("resolves a finding to the held check it names, with its held symptom", () => {
    const addresses = everyOk({
      entries: ["CD-17#clock-sources", "CD-27#test-body-logic", "CD-2#cast-expressions"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [clockSources, testBodyLogic, castExpressions] = addresses.value;
    const fixtures = createReportFixtures({ clockSources, testBodyLogic, castExpressions });
    const held: HeldCheck<"title"> = {
      ...fixtures.castCheck,
      heldSymptom: { title: CLAIMED_TYPE.title },
    };
    const engines = createCheckEngines({ catalogues: [{ checks: [held] }] });
    const observation = createFinding({
      mechanism: ESLINT,
      check: "claimed-type#cast-expressions",
    });

    const resolved = resolveObservedCheck({ engines, observation });

    expect(resolved).toEqual({ outcome: "ok", value: held });
  });
});

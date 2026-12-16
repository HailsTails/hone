import { assert, describe, expect, it } from "vitest";

import { createRuleContent } from "../language-layer/rule-content.ts";
import type {
  Check,
  Engine,
  Principle,
  Symptom,
  SymptomCatalogue,
  AuthorisedLocationKind,
  UnboundRecordKind,
} from "../language-layer/symptom-catalogue.ts";
import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import { createClauseAddress } from "../rule-set/create-clause-address.ts";
import { createRuleSetName } from "../rule-set/create-rule-set-name.ts";
import { createNamedCheckChoices, type RuleSetCatalogue } from "./check-choices.ts";
import { everyOk } from "./every-ok.ts";
import type { GivenCheckSettings, ListedCheck } from "./settings-file.ts";

const NO_HIDDEN_EFFECTS: Principle = {
  ruleSet: TOOL_RULE_SET,
  name: "no-hidden-effects",
  title: "No hidden effects",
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

const WALKER: Engine = { name: "walker" };

const ESLINT: Engine = { name: "eslint" };

const LOOP_KEYWORD: Symptom = {
  ruleSet: "hone",
  name: "loop-keyword",
  title: "Loop keyword",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const REBINDING: Symptom = { ...LOOP_KEYWORD, name: "rebinding", title: "Rebinding" };

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const LOOP_KEYWORD_TEST_BODY = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const REBINDING_TEST_BODY = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const REBINDING_LAYERING = {
  name: "layering",
  symptom: REBINDING,
  page: "rebinding/layering.md",
  engines: [WALKER],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const createSettingsFixtures = (addresses: {
  readonly loops: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
  readonly layering: ClauseAddress;
}) => {
  const loopKeywordLoops: Check = { ...LOOP_KEYWORD_LOOPS, clause: addresses.loops };
  const loopKeywordTestBody: Check = { ...LOOP_KEYWORD_TEST_BODY, clause: addresses.testBodyLogic };
  const rebindingTestBody: Check = { ...REBINDING_TEST_BODY, clause: addresses.testBodyLogic };
  const rebindingLayering: Check = { ...REBINDING_LAYERING, clause: addresses.layering };

  const settingsCatalogue: SymptomCatalogue = {
    principles: [NO_HIDDEN_EFFECTS],
    rules: [],
    cases: [],
    recipes: [],
    recordKinds: [AUTHORISED_LOCATION, DEBT],
    symptoms: [LOOP_KEYWORD, REBINDING],
    clauses: [
      { clause: addresses.loops, sight: { kind: "one-symptom", symptom: LOOP_KEYWORD } },
      {
        clause: addresses.testBodyLogic,
        sight: {
          kind: "symptom-by-form",
          forms: [
            { form: "a-for-loop", symptom: LOOP_KEYWORD },
            { form: "a-let", symptom: REBINDING },
          ],
        },
      },
      { clause: addresses.layering, sight: { kind: "one-symptom", symptom: REBINDING } },
    ],
    checks: [loopKeywordLoops, loopKeywordTestBody, rebindingTestBody],
    namedBans: [],
  };

  const catalogues: readonly RuleSetCatalogue[] = [
    { ruleSet: "hone", catalogue: settingsCatalogue },
  ];

  return {
    loopKeywordLoops,
    loopKeywordTestBody,
    rebindingTestBody,
    rebindingLayering,
    settingsCatalogue,
    catalogues,
  };
};

const LISTED_TEST_BODY: readonly ListedCheck[] = [
  {
    address: { ruleSet: "hone", check: "loop-keyword#test-body" },
    state: { state: "run", engine: "walker" },
  },
  {
    address: { ruleSet: "hone", check: "rebinding#test-body" },
    state: { state: "run", engine: "walker" },
  },
];

const LISTED_LOOPS: ListedCheck = {
  address: { ruleSet: "hone", check: "loop-keyword#loops" },
  state: { state: "not-adopted" },
};

const CATALOGUE_ADDRESSES = ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const;

describe("createNamedCheckChoices", () => {
  it("keeps different editions for two checks that share an implementation", () => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const first: GivenCheckSettings = {
      address: { ruleSet: "hone", check: "loop-keyword#test-body" },
      values: { edition: "1" },
    };
    const second: GivenCheckSettings = {
      address: { ruleSet: "hone", check: "rebinding#test-body" },
      values: { edition: "2" },
    };

    const choices = createNamedCheckChoices({
      catalogues: fixtures.catalogues,
      content: createRuleContent({ catalogues: fixtures.catalogues }),
      checks: LISTED_TEST_BODY,
      checkSettings: [first, second],
      forfeitureOverrides: [],
    });

    assert(choices.outcome === "ok");
    const { content, ...chosen } = choices.value;
    expect({ chosen, catalogue: content.catalogue }).toEqual({
      chosen: {
        checks: [
          {
            address: first.address,
            check: fixtures.loopKeywordTestBody,
            choice: { state: "run", mechanism: "walker", settings: first },
          },
          {
            address: second.address,
            check: fixtures.rebindingTestBody,
            choice: { state: "run", mechanism: "walker", settings: second },
          },
        ],
        available: [fixtures.loopKeywordLoops],
      },
      catalogue: fixtures.settingsCatalogue,
    });
  });

  it("allows one check to run when another check of the same piece is off", () => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });

    const choices = createNamedCheckChoices({
      catalogues: fixtures.catalogues,
      content: createRuleContent({ catalogues: fixtures.catalogues }),
      checks: [
        {
          address: { ruleSet: "hone", check: "loop-keyword#test-body" },
          state: { state: "run", engine: "walker" },
        },
        {
          address: { ruleSet: "hone", check: "rebinding#test-body" },
          state: { state: "not-adopted" },
        },
      ],
      checkSettings: [],
      forfeitureOverrides: [],
    });

    assert(choices.outcome === "ok");
    const { checks, available } = choices.value;
    expect({ checks, available }).toEqual({
      checks: [
        {
          address: { ruleSet: "hone", check: "loop-keyword#test-body" },
          check: fixtures.loopKeywordTestBody,
          choice: { state: "run", mechanism: "walker", settings: undefined },
        },
        {
          address: { ruleSet: "hone", check: "rebinding#test-body" },
          check: fixtures.rebindingTestBody,
          choice: { state: "not-adopted" },
        },
      ],
      available: [fixtures.loopKeywordLoops],
    });
  });
  it("runs one check while its sibling on the same piece is unlisted", () => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const [listed] = LISTED_TEST_BODY;

    const choices = createNamedCheckChoices({
      catalogues: fixtures.catalogues,
      content: createRuleContent({ catalogues: fixtures.catalogues }),
      checks: [listed],
      checkSettings: [],
      forfeitureOverrides: [],
    });

    assert(choices.outcome === "ok");
    const { content, ...chosen } = choices.value;
    expect({ chosen, catalogue: content.catalogue }).toEqual({
      chosen: {
        checks: [
          {
            address: listed.address,
            check: fixtures.loopKeywordTestBody,
            choice: { state: "run", mechanism: "walker", settings: undefined },
          },
        ],
        available: [fixtures.loopKeywordLoops],
      },
      catalogue: fixtures.settingsCatalogue,
    });
  });

  it("applies supplied settings only to the selected check that owns them", () => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const settings: GivenCheckSettings = {
      address: LISTED_TEST_BODY[1].address,
      values: { edition: "2" },
    };

    const choices = createNamedCheckChoices({
      catalogues: fixtures.catalogues,
      content: createRuleContent({ catalogues: fixtures.catalogues }),
      checks: LISTED_TEST_BODY,
      checkSettings: [settings],
      forfeitureOverrides: [],
    });

    assert(choices.outcome === "ok");
    const { checks, available } = choices.value;
    expect({ checks, available }).toEqual({
      checks: [
        {
          address: LISTED_TEST_BODY[0].address,
          check: fixtures.loopKeywordTestBody,
          choice: { state: "run", mechanism: "walker", settings: undefined },
        },
        {
          address: LISTED_TEST_BODY[1].address,
          check: fixtures.rebindingTestBody,
          choice: { state: "run", mechanism: "walker", settings },
        },
      ],
      available: [fixtures.loopKeywordLoops],
    });
  });

  it("offers as available every check of a listed symptom that is listed nowhere", () => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });

    const choices = createNamedCheckChoices({
      catalogues: fixtures.catalogues,
      content: createRuleContent({ catalogues: fixtures.catalogues }),
      checks: LISTED_TEST_BODY,
      checkSettings: [],
      forfeitureOverrides: [],
    });

    assert(choices.outcome === "ok");
    expect(choices.value.available).toEqual([fixtures.loopKeywordLoops]);
  });

  it("offers no team check as available for a listed Hone symptom that shares its name", () => {
    const addresses = everyOk({
      entries: [
        "CD-15#loops",
        "CD-27#test-body-logic",
        "CD-13#layering",
        "team/CD-15#loops",
      ] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering, teamLoopsClause] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const team = teamLoopsClause.ruleSet;
    const teamLoopKeyword: Symptom = { ...LOOP_KEYWORD, ruleSet: team };
    const teamLoops: Check = {
      ...fixtures.loopKeywordLoops,
      name: "team-loops",
      symptom: teamLoopKeyword,
      clause: teamLoopsClause,
    };

    const catalogues: readonly RuleSetCatalogue[] = [
      ...fixtures.catalogues,
      {
        ruleSet: team,
        catalogue: {
          ...fixtures.settingsCatalogue,
          symptoms: [teamLoopKeyword],
          clauses: [],
          checks: [teamLoops],
        },
      },
    ];

    const choices = createNamedCheckChoices({
      catalogues,
      content: createRuleContent({ catalogues }),
      checks: LISTED_TEST_BODY,
      checkSettings: [],
      forfeitureOverrides: [],
    });

    assert(choices.outcome === "ok");
    expect(choices.value.available).toEqual([fixtures.loopKeywordLoops]);
  });

  it("chooses only the listed checks when the catalogue gains a check under a listed symptom, and offers the new check as available", () => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const grown = {
      ...fixtures.settingsCatalogue,
      checks: [...fixtures.settingsCatalogue.checks, fixtures.rebindingLayering],
    };

    const grownCatalogues: readonly RuleSetCatalogue[] = [{ ruleSet: "hone", catalogue: grown }];

    const choices = createNamedCheckChoices({
      catalogues: grownCatalogues,
      content: createRuleContent({ catalogues: grownCatalogues }),
      checks: [...LISTED_TEST_BODY, LISTED_LOOPS],
      checkSettings: [],
      forfeitureOverrides: [],
    });

    assert(choices.outcome === "ok");
    const { content, ...chosen } = choices.value;
    expect({ chosen, catalogue: content.catalogue }).toEqual({
      chosen: {
        checks: [
          {
            address: LISTED_TEST_BODY[0].address,
            check: fixtures.loopKeywordTestBody,
            choice: { state: "run", mechanism: "walker", settings: undefined },
          },
          {
            address: LISTED_TEST_BODY[1].address,
            check: fixtures.rebindingTestBody,
            choice: { state: "run", mechanism: "walker", settings: undefined },
          },
          {
            address: LISTED_LOOPS.address,
            check: fixtures.loopKeywordLoops,
            choice: { state: "not-adopted" },
          },
        ],
        available: [fixtures.rebindingLayering],
      },
      catalogue: grown,
    });
  });

  it.each([
    {
      name: "a check no catalogue holds",
      checks: [
        {
          address: { ruleSet: "hone", check: "loop-keyword#nowhere" },
          state: { state: "run", engine: "walker" },
        },
      ],
      checkSettings: [],
      forfeitureOverrides: [],
      refusal: { kind: "unknown-check", address: "loop-keyword#nowhere" },
    },
    {
      name: "a review-only clause listed as a check of a symptom it sees",
      checks: [
        { address: { ruleSet: "hone", check: "rebinding#layering" }, state: { state: "not-run" } },
      ],
      checkSettings: [],
      forfeitureOverrides: [],
      refusal: { kind: "review-only-listed", address: "rebinding#layering" },
    },
    {
      name: "a check run by an engine it does not have",
      checks: [
        {
          address: { ruleSet: "hone", check: "loop-keyword#test-body" },
          state: { state: "run", engine: "eslint" },
        },
      ],
      checkSettings: [],
      forfeitureOverrides: [],
      refusal: {
        kind: "engine-not-allowed",
        address: "loop-keyword#test-body",
        engine: "eslint",
        engines: ["walker"],
      },
    },
    {
      name: "a check run by a name that is no engine of Hone's",
      checks: [
        {
          address: { ruleSet: "hone", check: "loop-keyword#test-body" },
          state: { state: "run", engine: "biome" },
        },
      ],
      checkSettings: [],
      forfeitureOverrides: [],
      refusal: {
        kind: "engine-not-allowed",
        address: "loop-keyword#test-body",
        engine: "biome",
        engines: ["walker"],
      },
    },
    {
      name: "a check listed twice, once with Hone's rule set named",
      checks: [
        LISTED_LOOPS,
        { address: { ruleSet: "hone", check: "loop-keyword#loops" }, state: { state: "not-run" } },
      ],
      checkSettings: [],
      forfeitureOverrides: [],
      refusal: {
        kind: "duplicate-check",
        key: "checks",
        address: "loop-keyword#loops",
        prefixedAddress: "hone/loop-keyword#loops",
      },
    },
    {
      name: "settings on a check that is not adopted",
      checks: [LISTED_LOOPS],
      checkSettings: [
        { address: { ruleSet: "hone", check: "loop-keyword#loops" }, values: { edition: "2" } },
      ],
      refusal: {
        kind: "check-settings-refused",
        address: "loop-keyword#loops",
        listing: "not-adopted",
      },
    },
    {
      name: "settings on a check that is not listed",
      checks: LISTED_TEST_BODY,
      checkSettings: [
        { address: { ruleSet: "hone", check: "loop-keyword#loops" }, values: { edition: "2" } },
      ],
      refusal: {
        kind: "check-settings-refused",
        address: "loop-keyword#loops",
        listing: "unlisted",
      },
    },
    {
      name: "settings on an unknown check",
      checks: LISTED_TEST_BODY,
      checkSettings: [
        { address: { ruleSet: "hone", check: "loop-keyword#nowhere" }, values: { edition: "2" } },
      ],
      refusal: { kind: "unknown-check", address: "loop-keyword#nowhere" },
    },
    {
      name: "settings given twice for one check",
      checks: LISTED_TEST_BODY,
      checkSettings: [
        { address: { ruleSet: "hone", check: "rebinding#test-body" }, values: { edition: "2" } },
        { address: { ruleSet: "hone", check: "rebinding#test-body" }, values: { edition: "1" } },
      ],
      refusal: {
        kind: "duplicate-check",
        key: "checkSettings",
        address: "rebinding#test-body",
        prefixedAddress: "hone/rebinding#test-body",
      },
    },
  ] as const)("refuses $name", ({ checks, checkSettings, refusal }) => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });

    const choices = createNamedCheckChoices({
      catalogues: fixtures.catalogues,
      content: createRuleContent({ catalogues: fixtures.catalogues }),
      checks,
      checkSettings,
      forfeitureOverrides: [],
    });

    expect(choices).toEqual({
      outcome: "failed",
      error: refusal,
    });
  });

  it("carries a forfeiture override onto the running check it names", () => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const [first, second] = LISTED_TEST_BODY;

    const choices = createNamedCheckChoices({
      catalogues: fixtures.catalogues,
      content: createRuleContent({ catalogues: fixtures.catalogues }),
      checks: LISTED_TEST_BODY,
      checkSettings: [],
      forfeitureOverrides: [{ address: second.address, forfeiture: "no-new-findings" }],
    });

    assert(choices.outcome === "ok");
    const { checks, available } = choices.value;
    expect({ checks, available }).toEqual({
      checks: [
        {
          address: first.address,
          check: fixtures.loopKeywordTestBody,
          choice: { state: "run", mechanism: "walker", settings: undefined },
        },
        {
          address: second.address,
          check: fixtures.rebindingTestBody,
          choice: {
            state: "run",
            mechanism: "walker",
            settings: undefined,
            forfeiture: "no-new-findings",
          },
        },
      ],
      available: [fixtures.loopKeywordLoops],
    });
  });

  it.each([
    {
      name: "an override on a check that is not adopted",
      checks: [LISTED_LOOPS],
      forfeitureOverrides: [
        {
          address: { ruleSet: "hone", check: "loop-keyword#loops" },
          forfeiture: "no-new-findings",
        },
      ],
      refusal: {
        kind: "forfeiture-override-refused",
        address: "loop-keyword#loops",
        listing: "not-adopted",
      },
    },
    {
      name: "an override on a check that is not listed",
      checks: LISTED_TEST_BODY,
      forfeitureOverrides: [
        { address: { ruleSet: "hone", check: "loop-keyword#loops" }, forfeiture: "this-run" },
      ],
      refusal: {
        kind: "forfeiture-override-refused",
        address: "loop-keyword#loops",
        listing: "unlisted",
      },
    },
    {
      name: "an override on an unknown check",
      checks: LISTED_TEST_BODY,
      forfeitureOverrides: [
        { address: { ruleSet: "hone", check: "loop-keyword#nowhere" }, forfeiture: "this-run" },
      ],
      refusal: { kind: "unknown-check", address: "loop-keyword#nowhere" },
    },
    {
      name: "one check named under two modes",
      checks: LISTED_TEST_BODY,
      forfeitureOverrides: [
        { address: { ruleSet: "hone", check: "rebinding#test-body" }, forfeiture: "this-run" },
        {
          address: { ruleSet: "hone", check: "rebinding#test-body" },
          forfeiture: "no-new-findings",
        },
      ],
      refusal: {
        kind: "duplicate-check",
        key: "forfeitureOverrides",
        address: "rebinding#test-body",
        prefixedAddress: "hone/rebinding#test-body",
      },
    },
  ] as const)("refuses $name", ({ checks, forfeitureOverrides, refusal }) => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });

    const choices = createNamedCheckChoices({
      catalogues: fixtures.catalogues,
      content: createRuleContent({ catalogues: fixtures.catalogues }),
      checks,
      checkSettings: [],
      forfeitureOverrides,
    });

    expect(choices).toEqual({ outcome: "failed", error: refusal });
  });

  it("refuses a check in a rule set with no catalogue yet", () => {
    const addresses = everyOk({ entries: CATALOGUE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [loops, testBodyLogic, layering] = addresses.value;
    const fixtures = createSettingsFixtures({ loops, testBodyLogic, layering });
    const teamName = createRuleSetName("team");
    assert(teamName.outcome === "ok");
    const team = { name: teamName.value };
    const checks = [
      {
        address: { ruleSet: team, check: "loop-keyword#loops" },
        state: { state: "run", engine: "walker" },
      },
    ] satisfies readonly ListedCheck[];

    const choices = createNamedCheckChoices({
      catalogues: fixtures.catalogues,
      content: createRuleContent({ catalogues: fixtures.catalogues }),
      checks,
      checkSettings: [],
      forfeitureOverrides: [],
    });

    expect(choices).toEqual({
      outcome: "failed",
      error: { kind: "unknown-check", address: "team/loop-keyword#loops" },
    });
  });
});

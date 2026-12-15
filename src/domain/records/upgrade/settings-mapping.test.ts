import { assert, describe, expect, it } from "vitest";

import type { ClauseChecks } from "../../language-layer/clause-checks.ts";
import type { Check, Engine, Symptom } from "../../language-layer/symptom-catalogue.ts";
import { createRepoPath } from "../../repository/repo-path.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../rule-set/create-clause-address.ts";
import { createRuleSetName } from "../../rule-set/create-rule-set-name.ts";
import { everyOk } from "../../settings/every-ok.ts";
import type { ConsumerSelectionFile } from "../../settings/selection/selection-file.ts";
import type { SettingsFile } from "../../settings/settings-file.ts";
import { mappedSettings, type SettingsMappingRequest } from "./settings-mapping.ts";

const AUDIT = "walker" as const;

const LOOPS_CHECK = { ruleSet: "hone", check: "loop-count#loops" } as const;

const SHARED_SYMPTOM_LOOPS_CHECK = { ruleSet: "hone", check: "loop-keyword#loops" } as const;

const LOOP_KEYWORD_TEST_BODY = { ruleSet: "hone", check: "loop-keyword#test-body" } as const;

const REBINDING_TEST_BODY = { ruleSet: "hone", check: "rebinding#test-body" } as const;

const BASE_SELECTION: ConsumerSelectionFile = {
  version: 1,
  ruleSets: [],
  clauses: [],
  exclude: [],
  eslintConfigRoots: [],
  fileExceptionWhyChains: "required",
  reportOutput: "full",
  assessment: { forfeiture: "this-run" },
  clauseSettings: [],
  checkEditions: "pinned",
};

const BASE_SETTINGS: SettingsFile = {
  exclude: [],
  ruleSets: [],
  checks: [],
  checkSettings: [],
  forfeiture: "this-run",
  forfeitureOverrides: [],
  reportOutput: "full",
  checkEditions: "pinned",
  eslintConfigLookup: { lookup: "detected" },
  eslintConfigRoots: [],
  conventions: {
    conventions: {
      generated: [],
      layers: [],
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      fixtures: ["fixtures", "__fixtures__", "test-fixtures"],
    },
    declared: [],
  },
};

const ESLINT = "eslint" as const;

const WALKER: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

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

const REBINDING: Symptom = {
  ruleSet: "hone",
  name: "rebinding",
  title: "Rebinding",
  seen: "`for` or `while`.",
  mayIndicate: [],
  breachUsuallySits: "in the unit",
  recipes: [],
  correctUses: [],
};

const LOOP_KEYWORD_LOOPS = {
  name: "loops",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/loops.md",
  engines: [WALKER, ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const TEST_BODY_LOOP_KEYWORD_CHECK = {
  name: "test-body",
  symptom: LOOP_KEYWORD,
  page: "loop-keyword/test-body.md",
  engines: [WALKER],
  forms: ["a-for-loop"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const TEST_BODY_REBINDING_CHECK = {
  name: "test-body",
  symptom: REBINDING,
  page: "rebinding/test-body.md",
  engines: [WALKER],
  forms: ["a-let"],
  findingSpecifics: [],
} satisfies Omit<Check, "clause">;

const OWN_SYMPTOM_LOOPS_CHECK = {
  ...LOOP_KEYWORD_LOOPS,
  symptom: { ...LOOP_KEYWORD_LOOPS.symptom, name: "loop-count" },
} satisfies Omit<Check, "clause">;

const TWO_ENGINE_CHECK = {
  ...LOOP_KEYWORD_LOOPS,
  engines: [WALKER, WALKER],
} satisfies Omit<Check, "clause">;

const createCrossDisciplineClauseChecks = (clauses: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
}): ClauseChecks =>
  new Map([
    ["CD-15#loops", [{ ...LOOP_KEYWORD_LOOPS, clause: clauses.loops }]],
    [
      "CD-27#test-body-logic",
      [
        { ...TEST_BODY_LOOP_KEYWORD_CHECK, clause: clauses.testBody },
        { ...TEST_BODY_REBINDING_CHECK, clause: clauses.testBody },
      ],
    ],
  ]);

const createBaseRequest = (clauses: {
  readonly loops: ClauseAddress;
  readonly testBody: ClauseAddress;
}): SettingsMappingRequest => ({
  selection: BASE_SELECTION,
  clauseChecks: new Map([
    ["CD-15#loops", [{ ...OWN_SYMPTOM_LOOPS_CHECK, clause: clauses.loops }]],
    [
      "CD-27#test-body-logic",
      [
        { ...TEST_BODY_LOOP_KEYWORD_CHECK, clause: clauses.testBody },
        { ...TEST_BODY_REBINDING_CHECK, clause: clauses.testBody },
      ],
    ],
  ]),
});

const createTwoEngineClauseChecks = (loops: ClauseAddress): ClauseChecks =>
  new Map([["CD-15#loops", [{ ...TWO_ENGINE_CHECK, clause: loops }]]]);

const createLoopsRun = (loops: ClauseAddress) =>
  ({
    ...BASE_SELECTION,
    clauses: [[loops, { state: "run", mechanism: AUDIT }]],
  }) satisfies ConsumerSelectionFile;

const okWith = (request: { readonly settings: Partial<SettingsFile> }) => ({
  outcome: "ok",
  value: { settings: { ...BASE_SETTINGS, ...request.settings }, drops: [] },
});

describe("mappedSettings carrying the settings that keep their name", () => {
  it("keeps a declared rule set and its location", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });
    const teamRulesFolder = createRepoPath("team-rules");
    assert(teamRulesFolder.outcome === "ok");

    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const location = { location: "folder", path: teamRulesFolder.value } as const;

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, ruleSets: [[team.value, location]] },
    });

    expect(mapped).toEqual(okWith({ settings: { ruleSets: [{ name: team.value, location }] } }));
  });

  it("keeps the excluded paths", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });
    const vendorFolder = createRepoPath("vendor");
    assert(vendorFolder.outcome === "ok");

    const vendor = vendorFolder.value;

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, exclude: [vendor] },
    });

    expect(mapped).toEqual(okWith({ settings: { exclude: [vendor] } }));
  });

  it("keeps a declared ESLint config lookup", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, eslintConfigLookup: "repository-root" },
    });

    expect(mapped).toEqual(
      okWith({
        settings: { eslintConfigLookup: { lookup: "declared", value: "repository-root" } },
      }),
    );
  });

  it("detects the ESLint config when version 1 declared no lookup", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings(baseRequest);

    expect(mapped).toEqual(okWith({ settings: { eslintConfigLookup: { lookup: "detected" } } }));
  });

  it("keeps the report output", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, reportOutput: "counts" },
    });

    expect(mapped).toEqual(okWith({ settings: { reportOutput: "counts" } }));
  });

  it("writes version 1's failures-only report output as actionable", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, reportOutput: "failures-only" },
    });

    expect(mapped).toEqual(okWith({ settings: { reportOutput: "actionable" } }));
  });

  it("moves the assessment's forfeiture to the top level, the adopter's own value", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, assessment: { forfeiture: "elsewhere" } },
    });

    expect(mapped).toEqual(okWith({ settings: { forfeiture: "elsewhere" } }));
  });

  it("keeps the check editions rule", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, checkEditions: "latest" },
    });

    expect(mapped).toEqual(okWith({ settings: { checkEditions: "latest" } }));
  });

  it("writes no ESLint projection setting, since version 1 has none", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings(baseRequest);

    expect(mapped).toEqual(okWith({ settings: {} }));
  });
});

describe("mappedSettings writing only the checks version 1 chose", () => {
  it.each([
    {
      name: "run",
      choice: { state: "run", mechanism: AUDIT } as const,
      state: { state: "run", engine: "walker" },
    },
    { name: "marked not-run", choice: { state: "not-run" } as const, state: { state: "not-run" } },
  ])(
    "leaves out the checks of an unselected discipline that share a symptom with a clause $name",
    ({ choice, state }) => {
      const addresses = everyOk({
        entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
        resolve: createClauseAddress,
      });
      assert(addresses.outcome === "ok");
      const [loops, testBody] = addresses.value;
      const crossDisciplineClauseChecks = createCrossDisciplineClauseChecks({ loops, testBody });

      const mapped = mappedSettings({
        clauseChecks: crossDisciplineClauseChecks,
        selection: { ...BASE_SELECTION, clauses: [[loops, choice]] },
      });

      expect(mapped).toEqual({
        outcome: "ok",
        value: {
          settings: { ...BASE_SETTINGS, checks: [{ address: SHARED_SYMPTOM_LOOPS_CHECK, state }] },
          drops: [],
        },
      });
    },
  );
});

describe("mappedSettings turning clauses into checks", () => {
  it("lists a clause run on a mechanism as its check, run by that check's engine on the mechanism", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: {
        ...BASE_SELECTION,
        clauses: [[loops, { state: "run", mechanism: AUDIT }]],
      },
    });

    expect(mapped).toEqual(
      okWith({
        settings: { checks: [{ address: LOOPS_CHECK, state: { state: "run", engine: "walker" } }] },
      }),
    );
  });

  it("lists one entry for each check of a clause that has two", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: {
        ...BASE_SELECTION,
        clauses: [[testBody, { state: "run", mechanism: AUDIT }]],
      },
    });

    expect(mapped).toEqual(
      okWith({
        settings: {
          checks: [
            { address: LOOP_KEYWORD_TEST_BODY, state: { state: "run", engine: "walker" } },
            { address: REBINDING_TEST_BODY, state: { state: "run", engine: "walker" } },
          ],
        },
      }),
    );
  });

  it("copies not-run to every check of the clause", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, clauses: [[testBody, { state: "not-run" }]] },
    });

    expect(mapped).toEqual(
      okWith({
        settings: {
          checks: [
            { address: LOOP_KEYWORD_TEST_BODY, state: { state: "not-run" } },
            { address: REBINDING_TEST_BODY, state: { state: "not-run" } },
          ],
        },
      }),
    );
  });

  it("copies not-adopted to the check of the clause", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, clauses: [[loops, { state: "not-adopted" }]] },
    });

    expect(mapped).toEqual(
      okWith({ settings: { checks: [{ address: LOOPS_CHECK, state: { state: "not-adopted" } }] } }),
    );
  });

  it("refuses a clause with no check", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic", "CD-13#layering"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody, layering] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, clauses: [[layering, { state: "not-run" }]] },
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: [{ kind: "clause-without-check", clause: "CD-13#layering" }],
    });
  });

  it("refuses a check with no engine on the mechanism the clause was run on", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: {
        ...BASE_SELECTION,
        clauses: [[testBody, { state: "run", mechanism: ESLINT }]],
      },
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: [
        { kind: "no-engine-on-mechanism", check: "loop-keyword#test-body", mechanism: ESLINT },
        { kind: "no-engine-on-mechanism", check: "rebinding#test-body", mechanism: ESLINT },
      ],
    });
  });

  it("refuses a check with two engines on the mechanism, naming both", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });
    const twoEngineClauseChecks = createTwoEngineClauseChecks(loops);

    const mapped = mappedSettings({
      ...baseRequest,
      clauseChecks: twoEngineClauseChecks,
      selection: {
        ...BASE_SELECTION,
        clauses: [[loops, { state: "run", mechanism: AUDIT }]],
      },
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "two-engines-on-mechanism",
          check: "loop-keyword#loops",
          mechanism: AUDIT,
          engines: ["walker", "walker"],
        },
      ],
    });
  });
});

describe("mappedSettings carrying ESLint config roots", () => {
  it("carries a non-empty list over as it is", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });
    const aFolder = createRepoPath("packages/a");
    assert(aFolder.outcome === "ok");

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, eslintConfigRoots: [aFolder.value] },
    });

    expect(mapped).toEqual(okWith({ settings: { eslintConfigRoots: [aFolder.value] } }));
  });

  it("writes an empty list when version 1 listed none", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings(baseRequest);

    expect(mapped).toEqual(okWith({ settings: { eslintConfigRoots: [] } }));
  });
});

describe("mappedSettings turning clauseSettings into checkSettings", () => {
  it("gives a setting to the check of the clause under the version 2 name", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });
    const loopsRun = createLoopsRun(loops);

    const mapped = mappedSettings({
      ...baseRequest,
      selection: {
        ...loopsRun,
        clauseSettings: [[loops, { confinedPackages: ["eslint"], limit: 5 }]],
      },
    });

    expect(mapped).toEqual(
      okWith({
        settings: {
          checks: [{ address: LOOPS_CHECK, state: { state: "run", engine: "walker" } }],
          checkSettings: [
            { address: LOOPS_CHECK, values: { confinedOutsideDependencies: ["eslint"], limit: 5 } },
          ],
        },
      }),
    );
  });

  it("gives the settings of a clause to every one of its checks", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: {
        ...BASE_SELECTION,
        clauses: [[testBody, { state: "run", mechanism: AUDIT }]],
        clauseSettings: [[testBody, { limit: 4 }]],
      },
    });

    expect(mapped).toEqual(
      okWith({
        settings: {
          checks: [
            { address: LOOP_KEYWORD_TEST_BODY, state: { state: "run", engine: "walker" } },
            { address: REBINDING_TEST_BODY, state: { state: "run", engine: "walker" } },
          ],
          checkSettings: [
            { address: LOOP_KEYWORD_TEST_BODY, values: { limit: 4 } },
            { address: REBINDING_TEST_BODY, values: { limit: 4 } },
          ],
        },
      }),
    );
  });

  it("copies the edition to the check's settings", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });
    const loopsRun = createLoopsRun(loops);

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...loopsRun, clauseSettings: [[loops, { edition: "2" }]] },
    });

    expect(mapped).toEqual(
      okWith({
        settings: {
          checks: [{ address: LOOPS_CHECK, state: { state: "run", engine: "walker" } }],
          checkSettings: [{ address: LOOPS_CHECK, values: { edition: "2" } }],
        },
      }),
    );
  });

  it("gives a setting the check may not declare as it is, leaving version 2's reader to refuse it", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });
    const loopsRun = createLoopsRun(loops);

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...loopsRun, clauseSettings: [[loops, { colour: "red" }]] },
    });

    expect(mapped).toEqual(
      okWith({
        settings: {
          checks: [{ address: LOOPS_CHECK, state: { state: "run", engine: "walker" } }],
          checkSettings: [{ address: LOOPS_CHECK, values: { colour: "red" } }],
        },
      }),
    );
  });
});

describe("mappedSettings dropping what version 2 has no setting for", () => {
  it("names the optional file exception why-chains as dropped", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings({
      ...baseRequest,
      selection: { ...BASE_SELECTION, fileExceptionWhyChains: "optional" },
    });

    expect(mapped).toEqual({
      outcome: "ok",
      value: {
        settings: BASE_SETTINGS,
        drops: [{ kind: "file-exception-why-chains", value: "optional" }],
      },
    });
  });

  it("drops nothing for the required why-chains, which lose nothing", () => {
    const addresses = everyOk({
      entries: ["CD-15#loops", "CD-27#test-body-logic"] as const,
      resolve: createClauseAddress,
    });
    assert(addresses.outcome === "ok");
    const [loops, testBody] = addresses.value;
    const baseRequest = createBaseRequest({ loops, testBody });

    const mapped = mappedSettings(baseRequest);

    expect(mapped).toEqual(okWith({ settings: {} }));
  });
});

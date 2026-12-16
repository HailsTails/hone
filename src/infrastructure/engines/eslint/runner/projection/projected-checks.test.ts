import { assert, describe, expect, it } from "vitest";

import type { Check, Engine } from "../../../../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type {
  TeamRuleSet,
  ClauseAddress,
} from "../../../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import type { CheckBinding, LintCheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { checksPluginImportOf, createProjectedNamedChecks } from "./projected-checks.ts";

const WALKER_ENGINE: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const createSkippedTestsCheck = (request: { readonly skippedTests: ClauseAddress }): Check => ({
  name: "skipped-tests",
  symptom: { ruleSet: TOOL_RULE_SET, name: "test-switched-off" },
  page: "test-switched-off/skipped-tests.md",
  clause: request.skippedTests,
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
});

const createNonNullAssertionsCheck = (request: {
  readonly nonNullAssertions: ClauseAddress;
}): Check => ({
  name: "non-null-assertions",
  symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
  page: "claimed-type/non-null-assertions.md",
  clause: request.nonNullAssertions,
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
});

const createParameterCountCheck = (request: { readonly parameterCount: ClauseAddress }): Check => ({
  name: "parameter-count",
  symptom: { ruleSet: TOOL_RULE_SET, name: "positional-parameters" },
  page: "positional-parameters/parameter-count.md",
  clause: request.parameterCount,
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
});

const createRebindingTestBody = (request: { readonly testBodyLogic: ClauseAddress }): Check => ({
  name: "test-body",
  symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
  page: "rebinding/test-body.md",
  clause: request.testBodyLogic,
  engines: [WALKER_ENGINE],
  forms: ["a-let"],
  findingSpecifics: [],
});

const createPluginChecks = (request: {
  readonly skippedTests: ClauseAddress;
  readonly parameterCount: ClauseAddress;
  readonly nonNullAssertions: ClauseAddress;
  readonly testBodyLogic: ClauseAddress;
}): readonly Check[] => [
  createSkippedTestsCheck({ skippedTests: request.skippedTests }),
  createNonNullAssertionsCheck({ nonNullAssertions: request.nonNullAssertions }),
  createParameterCountCheck({ parameterCount: request.parameterCount }),
  createRebindingTestBody({ testBodyLogic: request.testBodyLogic }),
];

const ESLINT = "eslint" as const;

const AUDIT = "walker" as const;

const PARAMETER_COUNT_BINDING = {
  address: "positional-parameters#parameter-count",
  ruleSet: TOOL_RULE_SET,
  engine: ESLINT,
  anchor: { kind: "file" },
  pieceRoot: "/install/eslint/positional-parameters/parameter-count",
  settings: {
    pluginNamespace: "hone-cd40",
    pluginModule: "cd40/cd40.eslint-plugin.ts",
    rule: "max-params",
  },
  checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
  checkSettings: {},
} satisfies Omit<LintCheckBinding, "edition">;

const SKIPPED_TESTS_BINDING = {
  checkOptions: { kind: "skipped-tests", coverage: "skips-and-fixmes" },
  address: "test-switched-off#skipped-tests",
  ruleSet: TOOL_RULE_SET,
  engine: ESLINT,
  anchor: { kind: "file" },
  pieceRoot: "/install/eslint/test-switched-off/skipped-tests",
  settings: {
    pluginNamespace: "hone-cd27",
    pluginModule: "cd27/cd27.eslint-plugin.ts",
    rule: "skipped-tests",
  },
  checkSettings: {},
} satisfies Omit<LintCheckBinding, "edition">;

const createTeamSkippedTestsCheck = (request: {
  readonly skippedTests: ClauseAddress;
  readonly teamSkippedTests: ClauseAddress;
  readonly team: TeamRuleSet;
}): Check => ({
  ...createSkippedTestsCheck({ skippedTests: request.skippedTests }),
  symptom: { ruleSet: request.team, name: "test-switched-off" },
  clause: request.teamSkippedTests,
});

const WALKER_BINDING = {
  address: "rebinding#test-body",
  ruleSet: TOOL_RULE_SET,
  engine: AUDIT,
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/rebinding/test-body",
  settings: { module: "test-body-logic.ts" },
  checkSettings: {},
} satisfies Omit<CheckBinding, "edition">;

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("createProjectedNamedChecks", () => {
  it("projects each ESLint binding's check under its rule id, with the piece's options, and no binding of another engine", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const parameterCount = createClauseAddress("CD-40#parameter-count");
    assert(parameterCount.outcome === "ok");
    const nonNullAssertions = createClauseAddress("CD-2#non-null-assertions");
    assert(nonNullAssertions.outcome === "ok");
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const pluginChecks = createPluginChecks({
      skippedTests: skippedTests.value,
      parameterCount: parameterCount.value,
      nonNullAssertions: nonNullAssertions.value,
      testBodyLogic: testBodyLogic.value,
    });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const skippedTestsBinding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: firstEdition.value,
    };
    const walkerBinding: CheckBinding = { ...WALKER_BINDING, edition: firstEdition.value };
    const parameterCountBinding: CheckBinding = {
      ...PARAMETER_COUNT_BINDING,
      edition: firstEdition.value,
    };
    const projectedNamedChecks = createProjectedNamedChecks({
      checks: pluginChecks,
      bindings: [skippedTestsBinding, walkerBinding, parameterCountBinding],
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "hone/test-switched-off#skipped-tests",
          options: [],
        },
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "positional-parameters",
          check: "parameter-count",
          ruleId: "hone/positional-parameters#parameter-count",
          options: [{ max: 2, countVoidThis: true }],
        },
      ],
    });
  });

  it("projects a scoped binding's scope onto its check and leaves an unscoped binding's check without one", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const parameterCount = createClauseAddress("CD-40#parameter-count");
    assert(parameterCount.outcome === "ok");
    const checks = [
      createSkippedTestsCheck({ skippedTests: skippedTests.value }),
      createParameterCountCheck({ parameterCount: parameterCount.value }),
    ];
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const scopedBinding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      scope: "tests",
      edition: firstEdition.value,
    };
    const unscopedBinding: CheckBinding = {
      ...PARAMETER_COUNT_BINDING,
      edition: firstEdition.value,
    };

    const projectedNamedChecks = createProjectedNamedChecks({
      checks,
      bindings: [scopedBinding, unscopedBinding],
    });

    expect(projectedNamedChecks).toStrictEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "hone/test-switched-off#skipped-tests",
          options: [],
          scope: "tests",
        },
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "positional-parameters",
          check: "parameter-count",
          ruleId: "hone/positional-parameters#parameter-count",
          options: [{ max: 2, countVoidThis: true }],
        },
      ],
    });
  });

  it("projects the options that belong to the selected ESLint edition", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const parameterCount = createClauseAddress("CD-40#parameter-count");
    assert(parameterCount.outcome === "ok");
    const nonNullAssertions = createClauseAddress("CD-2#non-null-assertions");
    assert(nonNullAssertions.outcome === "ok");
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const pluginChecks = createPluginChecks({
      skippedTests: skippedTests.value,
      parameterCount: parameterCount.value,
      nonNullAssertions: nonNullAssertions.value,
      testBodyLogic: testBodyLogic.value,
    });

    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const binding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: secondEdition.value,
      checkOptions: { kind: "skipped-tests", coverage: "including-conditional-and-todo" },
      settings: {
        pluginNamespace: "hone-cd27",
        pluginModule: "cd27/cd27.eslint-plugin.ts",
        rule: "skipped-tests",
      },
    };
    const projectedNamedChecks = createProjectedNamedChecks({
      checks: pluginChecks,
      bindings: [binding],
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "hone/test-switched-off#skipped-tests",
          options: ["conditional-and-todo"],
        },
      ],
    });
  });

  it("refuses an ESLint binding whose settings are not an ESLint piece's, naming its piece", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const parameterCount = createClauseAddress("CD-40#parameter-count");
    assert(parameterCount.outcome === "ok");
    const nonNullAssertions = createClauseAddress("CD-2#non-null-assertions");
    assert(nonNullAssertions.outcome === "ok");
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const pluginChecks = createPluginChecks({
      skippedTests: skippedTests.value,
      parameterCount: parameterCount.value,
      nonNullAssertions: nonNullAssertions.value,
      testBodyLogic: testBodyLogic.value,
    });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const skippedTestsBinding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: firstEdition.value,
    };
    const projectedNamedChecks = createProjectedNamedChecks({
      checks: pluginChecks,
      bindings: [{ ...skippedTestsBinding, settings: { module: "skipped-tests.ts" } }],
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: SKIPPED_TESTS_BINDING.pieceRoot,
        detail:
          '✖ Unrecognized key: "module"\n✖ Invalid input: expected string, received undefined\n  → at pluginNamespace\n✖ Invalid input: expected string, received undefined\n  → at rule\n✖ Invalid input: expected string, received undefined\n  → at pluginModule',
      },
    });
  });

  it("refuses an ESLint binding for a check only Walker runs", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const parameterCount = createClauseAddress("CD-40#parameter-count");
    assert(parameterCount.outcome === "ok");
    const nonNullAssertions = createClauseAddress("CD-2#non-null-assertions");
    assert(nonNullAssertions.outcome === "ok");
    const testBodyLogic = createClauseAddress("CD-27#test-body-logic");
    assert(testBodyLogic.outcome === "ok");
    const pluginChecks = createPluginChecks({
      skippedTests: skippedTests.value,
      parameterCount: parameterCount.value,
      nonNullAssertions: nonNullAssertions.value,
      testBodyLogic: testBodyLogic.value,
    });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerBinding: CheckBinding = { ...WALKER_BINDING, edition: firstEdition.value };
    const projectedNamedChecks = createProjectedNamedChecks({
      checks: pluginChecks,
      bindings: [
        {
          ...walkerBinding,
          ruleSet: TOOL_RULE_SET,
          engine: ESLINT,
          checkOptions: { kind: "none" },
          settings: SKIPPED_TESTS_BINDING.settings,
        },
      ],
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "failed",
      error: { kind: "check-unknown", address: WALKER_BINDING.address },
    });
  });

  it("refuses a team’s attempt to occupy Hone’s reserved plugin namespace", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const teamSkippedTests = createClauseAddress("team/CD-27#skipped-tests");
    assert(teamSkippedTests.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRuleSet: TeamRuleSet = { name: team.value };
    const teamSkippedTestsCheck = createTeamSkippedTestsCheck({
      skippedTests: skippedTests.value,
      teamSkippedTests: teamSkippedTests.value,
      team: teamRuleSet,
    });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const skippedTestsBinding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: firstEdition.value,
    };
    const projectedNamedChecks = createProjectedNamedChecks({
      checks: [teamSkippedTestsCheck],
      bindings: [
        {
          ...skippedTestsBinding,
          ruleSet: teamRuleSet,
          checkOptions: { kind: "piece" },
          settings: { pluginNamespace: "hone", pluginModule: "plugin.ts", rule: "no-skips" },
        },
      ],
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: SKIPPED_TESTS_BINDING.pieceRoot,
        detail: "the plugin namespace hone is reserved for Hone's own rules",
      },
    });
  });

  it("projects a team's check and Hone's check that share an address, each from its own rule set", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const teamSkippedTests = createClauseAddress("team/CD-27#skipped-tests");
    assert(teamSkippedTests.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRuleSet: TeamRuleSet = { name: team.value };
    const skippedTestsCheck = createSkippedTestsCheck({ skippedTests: skippedTests.value });
    const teamSkippedTestsCheck = createTeamSkippedTestsCheck({
      skippedTests: skippedTests.value,
      teamSkippedTests: teamSkippedTests.value,
      team: teamRuleSet,
    });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const skippedTestsBinding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: firstEdition.value,
    };
    const projectedNamedChecks = createProjectedNamedChecks({
      checks: [skippedTestsCheck, teamSkippedTestsCheck],
      bindings: [
        skippedTestsBinding,
        {
          ...skippedTestsBinding,
          ruleSet: teamRuleSet,
          checkOptions: { kind: "piece" },
          pieceRoot: "/repo/team",
          settings: { pluginNamespace: "team", pluginModule: "plugin.ts", rule: "no-skips" },
        },
      ],
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "hone/test-switched-off#skipped-tests",
          options: [],
        },
        {
          ruleSet: teamRuleSet,
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "team/no-skips",
          options: [],
          plugin: {
            namespace: "team",
            rule: "no-skips",
            module: "plugin.ts",
            pieceRoot: "/repo/team",
          },
        },
      ],
    });
  });

  it("refuses a team binding at an address only Hone's catalogue holds", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const skippedTestsCheck = createSkippedTestsCheck({ skippedTests: skippedTests.value });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const skippedTestsBinding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: firstEdition.value,
    };
    const projectedNamedChecks = createProjectedNamedChecks({
      checks: [skippedTestsCheck],
      bindings: [
        {
          ...skippedTestsBinding,
          ruleSet: { name: team.value },
          checkOptions: { kind: "piece" },
          settings: { pluginNamespace: "team", pluginModule: "plugin.ts", rule: "no-skips" },
        },
      ],
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "failed",
      error: { kind: "check-unknown", address: "test-switched-off#skipped-tests" },
    });
  });

  it("keeps a team's ESLint namespace and plugin module when projecting its named check", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const teamSkippedTests = createClauseAddress("team/CD-27#skipped-tests");
    assert(teamSkippedTests.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRuleSet: TeamRuleSet = { name: team.value };
    const teamSkippedTestsCheck = createTeamSkippedTestsCheck({
      skippedTests: skippedTests.value,
      teamSkippedTests: teamSkippedTests.value,
      team: teamRuleSet,
    });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projectedNamedChecks = createProjectedNamedChecks({
      checks: [teamSkippedTestsCheck],
      bindings: [
        {
          address: "test-switched-off#skipped-tests",
          engine: "eslint",
          ruleSet: teamRuleSet,
          checkOptions: { kind: "piece" },
          anchor: { kind: "file" },
          pieceRoot: "/repo/team",
          settings: {
            pluginNamespace: "team",
            pluginModule: "plugin.ts",
            rule: "no-skips",
            options: [{ allowed: ["warn"] }],
          },
          checkSettings: {},
          edition: firstEdition.value,
        },
      ],
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: teamRuleSet,
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "team/no-skips",
          options: [{ allowed: ["warn"] }],
          plugin: {
            namespace: "team",
            rule: "no-skips",
            module: "plugin.ts",
            pieceRoot: "/repo/team",
          },
        },
      ],
    });
  });

  it("projects a team's check whose piece reuses an outside rule as a reused source, with no plugin module", () => {
    const skippedTests = createClauseAddress("CD-27#skipped-tests");
    assert(skippedTests.outcome === "ok");
    const teamSkippedTests = createClauseAddress("team/CD-27#skipped-tests");
    assert(teamSkippedTests.outcome === "ok");
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRuleSet: TeamRuleSet = { name: team.value };
    const teamSkippedTestsCheck = createTeamSkippedTestsCheck({
      skippedTests: skippedTests.value,
      teamSkippedTests: teamSkippedTests.value,
      team: teamRuleSet,
    });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const projected = createProjectedNamedChecks({
      checks: [teamSkippedTestsCheck],
      bindings: [
        {
          address: "test-switched-off#skipped-tests",
          engine: "eslint",
          ruleSet: teamRuleSet,
          checkOptions: { kind: "piece" },
          anchor: { kind: "file" },
          pieceRoot: "/repo/team",
          settings: {
            pluginNamespace: "team",
            reuses: "eslint",
            rule: "no-param-reassign",
          },
          checkSettings: {},
          edition: firstEdition.value,
        },
      ],
    });

    expect(projected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: teamRuleSet,
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "team/no-param-reassign",
          options: [],
          plugin: { namespace: "team", rule: "no-param-reassign", reuses: "eslint" },
        },
      ],
    });
  });

  it("projects a selected check that has no version one clause", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const projectedNamedChecks = createProjectedNamedChecks({
      checks: [
        {
          name: "debug-call",
          symptom: { name: "leftover-debugging", ruleSet: TOOL_RULE_SET },
          engines: [ESLINT_ENGINE],
        },
        {
          name: "debug-statement",
          symptom: { name: "leftover-debugging", ruleSet: TOOL_RULE_SET },
          engines: [ESLINT_ENGINE],
        },
      ],
      bindings: [
        {
          address: "leftover-debugging#debug-call",
          ruleSet: TOOL_RULE_SET,
          engine: "eslint",
          checkOptions: { kind: "none" },
          anchor: { kind: "file" },
          pieceRoot: "/install/pieces/leftover-debugging",
          settings: {
            pluginNamespace: "original",
            pluginModule: "plugin.ts",
            rule: "debug-call",
            options: [{ allowed: ["warn"] }],
          },
          checkSettings: {},
          edition: firstEdition.value,
        },
      ],
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "leftover-debugging",
          check: "debug-call",
          ruleId: "hone/leftover-debugging#debug-call",
          options: [],
        },
      ],
    });
  });
});

describe("checksPluginImportOf", () => {
  it("imports the package's plugin export by name from a package install", () => {
    const roots = everyOk({
      entries: ["/repo", "/repo/node_modules/@hailstails/hone"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [repoRoot, hone] = roots.value;

    const checksPluginImport = checksPluginImportOf({
      path: PATH,
      importingDirectory: repoRoot,
      installRoot: hone,
      install: {
        form: "package",
        root: "/repo/node_modules/@hailstails/hone",
        name: "@hailstails/hone",
      },
    });

    expect(checksPluginImport).toEqual({
      placement: "importable",
      specifier: "@hailstails/hone/eslint-plugin",
    });
  });

  it("imports the plugin's source by a relative path from a source install", () => {
    const roots = everyOk({
      entries: ["/repo/packages/web", "/repo"] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [web, installRoot] = roots.value;

    const checksPluginImport = checksPluginImportOf({
      path: PATH,
      importingDirectory: web,
      installRoot,
      install: { form: "source" },
    });

    expect(checksPluginImport).toEqual({
      placement: "importable",
      specifier: "../../src/eslint-plugin.ts",
    });
  });
});

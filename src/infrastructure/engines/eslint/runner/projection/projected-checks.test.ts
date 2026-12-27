import { assert, describe, expect, it } from "vitest";

import type { Check, Engine } from "../../../../../domain/language-layer/symptom-catalogue.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/rule-set-facts.ts";
import type { TeamRuleSet } from "../../../../../domain/rule-set/rule-set-identity-types.ts";
import type { CheckBinding, LintCheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createEslintBindings } from "../pieces/eslint-binding.ts";
import type { ProjectedCheck } from "./checks-projection.ts";
import {
  checksPluginImportOf,
  createProjectedNamedChecks,
  mapProjectedChecksToReusedSources,
  mapProjectionFailureToRunnerFailure,
} from "./projected-checks.ts";

const WALKER_ENGINE: Engine = { name: "walker" };

const ESLINT_ENGINE: Engine = { name: "eslint" };

const SKIPPED_TESTS_CHECK: Check = {
  name: "skipped-tests",
  symptom: { ruleSet: TOOL_RULE_SET, name: "test-switched-off" },
  page: "test-switched-off/skipped-tests.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const PARAMETER_COUNT_CHECK: Check = {
  name: "parameter-count",
  symptom: { ruleSet: TOOL_RULE_SET, name: "positional-parameters" },
  page: "positional-parameters/parameter-count.md",
  engines: [ESLINT_ENGINE],
  forms: [],
  findingSpecifics: [],
};

const PLUGIN_CHECKS: readonly Check[] = [
  SKIPPED_TESTS_CHECK,
  {
    name: "non-null-assertions",
    symptom: { ruleSet: TOOL_RULE_SET, name: "claimed-type" },
    page: "claimed-type/non-null-assertions.md",
    engines: [ESLINT_ENGINE],
    forms: [],
    findingSpecifics: [],
  },
  PARAMETER_COUNT_CHECK,
  {
    name: "test-body",
    symptom: { ruleSet: TOOL_RULE_SET, name: "rebinding" },
    page: "rebinding/test-body.md",
    engines: [WALKER_ENGINE],
    forms: [
      {
        name: "a-let",
        fix: "A reassigned local makes the test depend on hidden state. Keep the expected values fixed and assert the interaction you need to observe.",
      },
    ],
    findingSpecifics: [],
  },
];

const ESLINT = "eslint" as const;

const PARAMETER_COUNT_BINDING = {
  address: "positional-parameters#parameter-count",
  ruleSet: TOOL_RULE_SET,
  engine: ESLINT,
  anchor: { kind: "file" },
  pieceRoot: "/install/eslint/positional-parameters/parameter-count",
  settings: {
    pluginNamespace: "hone-positional-parameters",
    pluginModule: "cd40/cd40.eslint-plugin.ts",
    rule: "max-params",
  },
  checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
  settingValues: {},
} satisfies Omit<LintCheckBinding, "edition">;

const SKIPPED_TESTS_BINDING = {
  checkOptions: { kind: "skipped-tests", coverage: "skips-and-fixmes" },
  address: "test-switched-off#skipped-tests",
  ruleSet: TOOL_RULE_SET,
  engine: ESLINT,
  anchor: { kind: "file" },
  pieceRoot: "/install/eslint/test-switched-off/skipped-tests",
  settings: {
    pluginNamespace: "hone-test-switched-off",
    pluginModule: "cd27/cd27.eslint-plugin.ts",
    rule: "skipped-tests",
  },
  settingValues: {},
} satisfies Omit<LintCheckBinding, "edition">;

const createTeamSkippedTestsCheck = (request: { readonly team: TeamRuleSet }): Check => ({
  ...SKIPPED_TESTS_CHECK,
  symptom: { ruleSet: request.team, name: "test-switched-off" },
});

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

describe("createProjectedNamedChecks", () => {
  it("projects each ESLint binding's check under its rule id, with the piece's options", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const skippedTestsBinding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: firstEdition.value,
    };
    const parameterCountBinding: CheckBinding = {
      ...PARAMETER_COUNT_BINDING,
      edition: firstEdition.value,
    };

    const eslintBindings = createEslintBindings({
      bindings: [skippedTestsBinding, parameterCountBinding],
    });
    assert(eslintBindings.outcome === "ok");

    const projectedNamedChecks = createProjectedNamedChecks({
      checks: PLUGIN_CHECKS,
      eslintBindings: eslintBindings.value,
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          reported: [],
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "hone/test-switched-off#skipped-tests",
          options: [],
        },
        {
          ruleSet: TOOL_RULE_SET,
          reported: [],
          symptom: "positional-parameters",
          check: "parameter-count",
          ruleId: "hone/positional-parameters#parameter-count",
          options: [{ max: 2, countVoidThis: true }],
        },
      ],
    });
  });

  it("projects the options a binding gives each folder", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBindings = createEslintBindings({
      bindings: [
        {
          ...SKIPPED_TESTS_BINDING,
          edition: firstEdition.value,
          folderOptions: [
            { folder: ".", checkOptions: { kind: "filename-case", casings: ["snake_case"] } },
          ],
        },
      ],
    });
    assert(eslintBindings.outcome === "ok");

    const projectedNamedChecks = createProjectedNamedChecks({
      checks: PLUGIN_CHECKS,
      eslintBindings: eslintBindings.value,
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          reported: [],
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "hone/test-switched-off#skipped-tests",
          options: [],
          folderOptions: [{ folder: ".", options: [{ casings: ["snake_case"] }] }],
        },
      ],
    });
  });

  it("projects a scoped binding's scope onto its check and leaves an unscoped binding's check without one", () => {
    const checks = [SKIPPED_TESTS_CHECK, PARAMETER_COUNT_CHECK];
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

    const eslintBindings = createEslintBindings({ bindings: [scopedBinding, unscopedBinding] });
    assert(eslintBindings.outcome === "ok");

    const projectedNamedChecks = createProjectedNamedChecks({
      checks,
      eslintBindings: eslintBindings.value,
    });

    expect(projectedNamedChecks).toStrictEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          reported: [],
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "hone/test-switched-off#skipped-tests",
          options: [],
          scope: "tests",
        },
        {
          ruleSet: TOOL_RULE_SET,
          reported: [],
          symptom: "positional-parameters",
          check: "parameter-count",
          ruleId: "hone/positional-parameters#parameter-count",
          options: [{ max: 2, countVoidThis: true }],
        },
      ],
    });
  });

  it("projects the options that belong to the selected ESLint edition", () => {
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const binding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: secondEdition.value,
      checkOptions: { kind: "skipped-tests", coverage: "including-conditional-and-todo" },
      settings: {
        pluginNamespace: "hone-test-switched-off",
        pluginModule: "cd27/cd27.eslint-plugin.ts",
        rule: "skipped-tests",
      },
    };

    const eslintBindings = createEslintBindings({ bindings: [binding] });
    assert(eslintBindings.outcome === "ok");

    const projectedNamedChecks = createProjectedNamedChecks({
      checks: PLUGIN_CHECKS,
      eslintBindings: eslintBindings.value,
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          reported: [],
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "hone/test-switched-off#skipped-tests",
          options: ["conditional-and-todo"],
        },
      ],
    });
  });

  it.each([
    { edition: "1", reported: [] },
    { edition: "2", reported: ["flagged-name"] },
  ] as const)(
    "projects what a binding's findings report at edition $edition",
    ({ edition, reported }) => {
      const selectedEdition = createEdition(edition);
      assert(selectedEdition.outcome === "ok");
      const flaggedNameFrom = createEdition("2");
      assert(flaggedNameFrom.outcome === "ok");
      const binding: CheckBinding = {
        ...SKIPPED_TESTS_BINDING,
        edition: selectedEdition.value,
        findingSpecificsFrom: { "flagged-name": flaggedNameFrom.value },
      };

      const eslintBindings = createEslintBindings({ bindings: [binding] });
      assert(eslintBindings.outcome === "ok");

      const projectedNamedChecks = createProjectedNamedChecks({
        checks: PLUGIN_CHECKS,
        eslintBindings: eslintBindings.value,
      });

      expect(projectedNamedChecks).toStrictEqual({
        outcome: "ok",
        value: [
          {
            ruleSet: TOOL_RULE_SET,
            reported,
            symptom: "test-switched-off",
            check: "skipped-tests",
            ruleId: "hone/test-switched-off#skipped-tests",
            options: [],
          },
        ],
      });
    },
  );

  it.each([
    { edition: "2", reuses: "typescript-eslint", sourceEdition: {} },
    { edition: "3", reuses: "typescript-eslint-extended", sourceEdition: { sourceEdition: "3" } },
    { edition: "4", reuses: "typescript-eslint-extended", sourceEdition: { sourceEdition: "3" } },
  ] as const)(
    "projects the edition whose source a built-in check takes at edition $edition",
    ({ edition, reuses, sourceEdition }) => {
      const selectedEdition = createEdition(edition);
      assert(selectedEdition.outcome === "ok");
      const binding: CheckBinding = {
        ...SKIPPED_TESTS_BINDING,
        edition: selectedEdition.value,
        settings: {
          pluginNamespace: "hone-test-switched-off",
          reuses: "typescript-eslint",
          reusesByEdition: { "3": "typescript-eslint-extended" },
          rule: "skipped-tests",
        },
      };

      const eslintBindings = createEslintBindings({ bindings: [binding] });
      assert(eslintBindings.outcome === "ok");

      const projectedNamedChecks = createProjectedNamedChecks({
        checks: PLUGIN_CHECKS,
        eslintBindings: eslintBindings.value,
      });

      expect(projectedNamedChecks).toStrictEqual({
        outcome: "ok",
        value: [
          {
            ruleSet: TOOL_RULE_SET,
            reported: [],
            symptom: "test-switched-off",
            check: "skipped-tests",
            ruleId: "hone/test-switched-off#skipped-tests",
            options: [],
            reuses,
            ...sourceEdition,
          },
        ],
      });
    },
  );

  it("refuses an ESLint binding for a check only Walker runs", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBindings = createEslintBindings({
      bindings: [
        {
          address: "rebinding#test-body",
          ruleSet: TOOL_RULE_SET,
          engine: ESLINT,
          anchor: { kind: "file" },
          pieceRoot: "/install/walker/rebinding/test-body",
          checkOptions: { kind: "piece" },
          settings: SKIPPED_TESTS_BINDING.settings,
          settingValues: {},
          edition: firstEdition.value,
        },
      ],
    });
    assert(eslintBindings.outcome === "ok");

    const projectedNamedChecks = createProjectedNamedChecks({
      checks: PLUGIN_CHECKS,
      eslintBindings: eslintBindings.value,
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "failed",
      error: { kind: "check-unknown", address: "rebinding#test-body" },
    });
  });

  it.each(["hone", "hone-core"])(
    "refuses a team’s piece in Hone’s plugin namespace %s",
    (pluginNamespace) => {
      const team = createRuleSetName("team");
      assert(team.outcome === "ok");
      const teamRuleSet: TeamRuleSet = { name: team.value };
      const teamSkippedTestsCheck = createTeamSkippedTestsCheck({ team: teamRuleSet });

      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const skippedTestsBinding: CheckBinding = {
        ...SKIPPED_TESTS_BINDING,
        edition: firstEdition.value,
      };

      const eslintBindings = createEslintBindings({
        bindings: [
          {
            ...skippedTestsBinding,
            ruleSet: teamRuleSet,
            checkOptions: { kind: "piece" },
            settings: { pluginNamespace, pluginModule: "plugin.ts", rule: "no-skips" },
          },
        ],
      });
      assert(eslintBindings.outcome === "ok");

      const projectedNamedChecks = createProjectedNamedChecks({
        checks: [teamSkippedTestsCheck],
        eslintBindings: eslintBindings.value,
      });

      expect(projectedNamedChecks).toEqual({
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: SKIPPED_TESTS_BINDING.pieceRoot,
          detail: { kind: "namespace-reserved", namespace: pluginNamespace },
        },
      });
    },
  );

  it.each(["hone", "hone-core"])(
    "projects Hone's own piece in the plugin namespace %s it registers",
    (pluginNamespace) => {
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const skippedTestsBinding: CheckBinding = {
        ...SKIPPED_TESTS_BINDING,
        settings: { ...SKIPPED_TESTS_BINDING.settings, pluginNamespace },
        edition: firstEdition.value,
      };
      const eslintBindings = createEslintBindings({ bindings: [skippedTestsBinding] });
      assert(eslintBindings.outcome === "ok");

      const projectedNamedChecks = createProjectedNamedChecks({
        checks: PLUGIN_CHECKS,
        eslintBindings: eslintBindings.value,
      });

      expect(projectedNamedChecks).toEqual({
        outcome: "ok",
        value: [
          {
            ruleSet: TOOL_RULE_SET,
            reported: [],
            symptom: "test-switched-off",
            check: "skipped-tests",
            ruleId: "hone/test-switched-off#skipped-tests",
            options: [],
          },
        ],
      });
    },
  );

  it("projects a team's check and Hone's check that share an address, each from its own rule set", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRuleSet: TeamRuleSet = { name: team.value };
    const teamSkippedTestsCheck = createTeamSkippedTestsCheck({ team: teamRuleSet });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const skippedTestsBinding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: firstEdition.value,
    };

    const eslintBindings = createEslintBindings({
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
    assert(eslintBindings.outcome === "ok");

    const projectedNamedChecks = createProjectedNamedChecks({
      checks: [SKIPPED_TESTS_CHECK, teamSkippedTestsCheck],
      eslintBindings: eslintBindings.value,
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          reported: [],
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "hone/test-switched-off#skipped-tests",
          options: [],
        },
        {
          ruleSet: teamRuleSet,
          reported: [],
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
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const skippedTestsBinding: CheckBinding = {
      ...SKIPPED_TESTS_BINDING,
      edition: firstEdition.value,
    };

    const eslintBindings = createEslintBindings({
      bindings: [
        {
          ...skippedTestsBinding,
          ruleSet: { name: team.value },
          checkOptions: { kind: "piece" },
          settings: { pluginNamespace: "team", pluginModule: "plugin.ts", rule: "no-skips" },
        },
      ],
    });
    assert(eslintBindings.outcome === "ok");

    const projectedNamedChecks = createProjectedNamedChecks({
      checks: [SKIPPED_TESTS_CHECK],
      eslintBindings: eslintBindings.value,
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "failed",
      error: { kind: "check-unknown", address: "test-switched-off#skipped-tests" },
    });
  });

  it("keeps a team's ESLint namespace and plugin module when projecting its named check", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRuleSet: TeamRuleSet = { name: team.value };
    const teamSkippedTestsCheck = createTeamSkippedTestsCheck({ team: teamRuleSet });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const eslintBindings = createEslintBindings({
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
          settingValues: {},
          edition: firstEdition.value,
        },
      ],
    });
    assert(eslintBindings.outcome === "ok");

    const projectedNamedChecks = createProjectedNamedChecks({
      checks: [teamSkippedTestsCheck],
      eslintBindings: eslintBindings.value,
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: teamRuleSet,
          reported: [],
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
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const teamRuleSet: TeamRuleSet = { name: team.value };
    const teamSkippedTestsCheck = createTeamSkippedTestsCheck({ team: teamRuleSet });

    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const eslintBindings = createEslintBindings({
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
          settingValues: {},
          edition: firstEdition.value,
        },
      ],
    });
    assert(eslintBindings.outcome === "ok");

    const projected = createProjectedNamedChecks({
      checks: [teamSkippedTestsCheck],
      eslintBindings: eslintBindings.value,
    });

    expect(projected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: teamRuleSet,
          reported: [],
          symptom: "test-switched-off",
          check: "skipped-tests",
          ruleId: "team/no-param-reassign",
          options: [],
          reuses: "eslint",
          plugin: {
            namespace: "team",
            rule: "no-param-reassign",
            reuses: "eslint",
            pieceRoot: "/repo/team",
          },
        },
      ],
    });
  });

  it("projects the outside source a check of Hone's own reuses, with no plugin", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const reusingBinding: CheckBinding = {
      ...PARAMETER_COUNT_BINDING,
      settings: {
        pluginNamespace: "hone-positional-parameters",
        reuses: "typescript-eslint",
        rule: "max-params",
      },
      edition: firstEdition.value,
    };

    const eslintBindings = createEslintBindings({ bindings: [reusingBinding] });
    assert(eslintBindings.outcome === "ok");

    const projected = createProjectedNamedChecks({
      checks: PLUGIN_CHECKS,
      eslintBindings: eslintBindings.value,
    });

    expect(projected).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          reported: [],
          symptom: "positional-parameters",
          check: "parameter-count",
          ruleId: "hone/positional-parameters#parameter-count",
          options: [{ max: 2, countVoidThis: true }],
          reuses: "typescript-eslint",
        },
      ],
    });
  });

  it("projects a selected check that has no version one clause", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const eslintBindings = createEslintBindings({
      bindings: [
        {
          address: "leftover-debugging#debug-call",
          ruleSet: TOOL_RULE_SET,
          engine: "eslint",
          checkOptions: { kind: "piece" },
          anchor: { kind: "file" },
          pieceRoot: "/install/pieces/leftover-debugging",
          settings: {
            pluginNamespace: "original",
            pluginModule: "plugin.ts",
            rule: "debug-call",
            options: [{ allowed: ["warn"] }],
          },
          settingValues: {},
          edition: firstEdition.value,
        },
      ],
    });
    assert(eslintBindings.outcome === "ok");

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
      eslintBindings: eslintBindings.value,
    });

    expect(projectedNamedChecks).toEqual({
      outcome: "ok",
      value: [
        {
          ruleSet: TOOL_RULE_SET,
          reported: [],
          symptom: "leftover-debugging",
          check: "debug-call",
          ruleId: "hone/leftover-debugging#debug-call",
          options: [{ allowed: ["warn"] }],
        },
      ],
    });
  });
});

describe("mapProjectedChecksToReusedSources", () => {
  it("names each source the projected checks reuse once, and none for a check that reuses nothing", () => {
    const ownCheck: ProjectedCheck = {
      ruleSet: TOOL_RULE_SET,
      reported: [],
      symptom: "positional-parameters",
      check: "parameter-count",
      ruleId: "hone/positional-parameters#parameter-count",
      options: [],
    };
    const reusingCheck: ProjectedCheck = { ...ownCheck, reuses: "typescript-eslint" };
    const projected: readonly ProjectedCheck[] = [
      reusingCheck,
      { ...reusingCheck, check: "parameter-names" },
      { ...reusingCheck, check: "skipped-tests", reuses: "eslint" },
      { ...ownCheck, check: "own-rule" },
    ];

    const sources = mapProjectedChecksToReusedSources({ projected });

    expect(sources).toEqual(["typescript-eslint", "eslint"]);
  });
});

describe("mapProjectionFailureToRunnerFailure", () => {
  it("keeps a piece the projection refused as that piece's failure", () => {
    const failure = {
      kind: "piece-invalid",
      pieceRoot: "/repo/team",
      detail: { kind: "unconverted", text: "no rule" },
    } as const;

    const runnerFailure = mapProjectionFailureToRunnerFailure({ failure });

    expect(runnerFailure).toEqual({
      kind: "piece-invalid",
      pieceRoot: "/repo/team",
      detail: { kind: "unconverted", text: "no rule" },
    });
  });

  it("names an address that names no ESLint check as the tool failing", () => {
    const failure = { kind: "check-unknown", address: "team-only#max-params" } as const;

    const runnerFailure = mapProjectionFailureToRunnerFailure({ failure });

    expect(runnerFailure).toEqual({
      kind: "tool-failed",
      detail: { kind: "check-not-on-eslint", address: "team-only#max-params" },
    });
  });
});

describe("checksPluginImportOf", () => {
  it("imports the package's plugin export by name from a package install", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const hone = createAbsoluteRoot("/repo/node_modules/@hailstails/hone");
    assert(hone.outcome === "ok");

    const checksPluginImport = checksPluginImportOf({
      path: PATH,
      importingDirectory: repoRoot.value,
      installRoot: hone.value,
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
    const web = createAbsoluteRoot("/repo/packages/web");
    assert(web.outcome === "ok");
    const installRoot = createAbsoluteRoot("/repo");
    assert(installRoot.outcome === "ok");

    const checksPluginImport = checksPluginImportOf({
      path: PATH,
      importingDirectory: web.value,
      installRoot: installRoot.value,
      install: { form: "source" },
    });

    expect(checksPluginImport).toEqual({
      placement: "importable",
      specifier: "../../src/eslint-plugin.ts",
    });
  });
});

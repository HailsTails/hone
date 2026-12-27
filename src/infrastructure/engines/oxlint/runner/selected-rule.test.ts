import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../domain/rule-set/create-rule-set-name.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/rule-set-facts.ts";
import {
  listTypedRules,
  listUntypedRules,
  mapRulesToTypeNeed,
  readRule,
  type SelectedOxlintRule,
} from "./selected-rule.ts";

const NATIVE: SelectedOxlintRule = {
  kind: "native",
  id: "typescript/no-explicit-any",
  options: [],
};

const TYPED: SelectedOxlintRule = {
  kind: "typed",
  id: "typescript/no-floating-promises",
  options: [],
};

describe("readRule", () => {
  it("uses the native binding without resolving an ESLint piece", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "positional-parameters#parameter-count",
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "function" },
        pieceRoot: "/hone/parameter-count",
        settings: { rule: "eslint/max-params" },
        checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        kind: "native",
        id: "eslint/max-params",
        options: [{ max: 2, countVoidThis: true }],
      },
    });
  });

  it("gives each folder Oxlint's arguments for the casings chosen there", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { web: "web" };
    assert(areRepoPaths(paths));
    const binding = {
      address: "name-off-its-casing#filename-case",
      engine: "oxlint",
      ruleSet: TOOL_RULE_SET,
      anchor: { kind: "file" },
      pieceRoot: "/hone/filename-case",
      checkOptions: { kind: "piece" },
      folderOptions: [
        { folder: ".", checkOptions: { kind: "filename-case", casings: ["snake_case"] } },
        {
          folder: paths.web,
          checkOptions: { kind: "filename-case", casings: ["camelCase", "PascalCase"] },
        },
      ],
      settingValues: {},
      edition: firstEdition.value,
    } as const;

    const native = readRule({
      binding: { ...binding, settings: { rule: "eslint/max-params" } },
    });
    const plugin = readRule({
      binding: {
        ...binding,
        settings: { rule: "filename-case", pluginNamespace: "hone-names", module: "names.ts" },
      },
    });

    expect(native).toEqual({
      outcome: "ok",
      value: {
        kind: "native",
        id: "eslint/max-params",
        options: [],
        folderOptions: [
          { folder: ".", options: [{ casings: ["snake_case"] }] },
          { folder: "web", options: [{ casings: ["camelCase", "PascalCase"] }] },
        ],
      },
    });
    expect(plugin).toEqual({
      outcome: "ok",
      value: {
        kind: "plugin",
        id: "hone-names/filename-case",
        namespace: "hone-names",
        module: expect.stringMatching(/names\.ts$/u),
        options: [],
        folderOptions: [
          { folder: ".", options: [{ casings: ["snake_case"] }] },
          { folder: "web", options: [{ casings: ["camelCase", "PascalCase"] }] },
        ],
      },
    });
  });

  it("uses the native nested-ternary rule with no options when the piece carries none", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "tangled-function#nested-ternary",
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "?" },
        pieceRoot: "/hone/nested-ternary",
        settings: { rule: "eslint/no-nested-ternary" },
        checkOptions: { kind: "piece" },
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: { kind: "native", id: "eslint/no-nested-ternary", options: [] },
    });
  });

  it("uses the selected edition and module from its own binding", () => {
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "test-switched-off#skipped-tests",
        checkOptions: { kind: "skipped-tests", coverage: "including-conditional-and-todo" },
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "skip" },
        pieceRoot: "/hone/skipped-tests",
        settings: {
          rule: "skipped-tests",
          pluginNamespace: "hone-test-switched-off-focused-tests",
          module: "oxlint-plugin.ts",
        },
        settingValues: {},
        edition: secondEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        kind: "plugin",
        id: "hone-test-switched-off-focused-tests/skipped-tests",
        namespace: "hone-test-switched-off-focused-tests",
        module: expect.stringMatching(/skipped-tests[/\\]oxlint-plugin\.ts$/u),
        options: ["conditional-and-todo"],
      },
    });
  });

  it("refuses a team's binding that names a Hone plugin, naming the team's piece", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "test-switched-off#skipped-tests",
        checkOptions: { kind: "piece" },
        engine: "oxlint",
        ruleSet: { name: acme.value },
        anchor: { kind: "keyword", keyword: "skip" },
        pieceRoot: "/repo/acme/skipped-tests",
        settings: {
          rule: "skipped-tests",
          pluginNamespace: "hone-test-switched-off-focused-tests",
          module: "oxlint-plugin.ts",
        },
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/repo/acme/skipped-tests",
        detail: { kind: "oxlint-plugin-on-team-check", address: "test-switched-off#skipped-tests" },
      },
    });
  });

  it("refuses a check another engine holds, naming both engines", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "positional-parameters#parameter-count",
        checkOptions: { kind: "piece" },
        engine: "eslint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "function" },
        pieceRoot: "/hone/parameter-count",
        settings: { rule: "eslint/max-params" },
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/hone/parameter-count",
        detail: {
          kind: "check-on-another-engine",
          address: "positional-parameters#parameter-count",
          engine: "eslint",
          runner: "oxlint",
        },
      },
    });
  });

  it.each([
    {
      name: "a native rule",
      settings: { rule: "eslint/max-params", severity: "error" },
      refused: { path: ["severity"], refusal: { kind: "key-not-allowed" } },
    },
    {
      name: "a rule without its plugin",
      settings: { rule: "max-params" },
      refused: { path: ["rule"], refusal: { kind: "text-misformed", form: "oxlint-rule-id" } },
    },
    {
      name: "a plugin's rule",
      settings: { pluginNamespace: "hone-loops", rule: "loops", module: "../loops.ts" },
      refused: { path: ["module"], refusal: { kind: "text-misformed", form: "piece-module" } },
    },
  ])("names the refused setting of $name and its piece", ({ settings, refused }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "counted-loop#loops",
        checkOptions: { kind: "piece" },
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "for" },
        pieceRoot: "/hone/loops",
        settings,
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/hone/loops",
        detail: { kind: "settings-refused", fields: [{ kind: "field-refused", ...refused }] },
      },
    });
  });

  it("refuses Hone's naming binding when its options filter by type, naming the piece", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "name-off-its-casing#naming-convention",
        checkOptions: { kind: "piece" },
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "identifier" },
        pieceRoot: "/hone/naming-convention",
        settings: {
          rule: "naming-convention",
          pluginNamespace: "hone-name-off-its-casing-naming-convention",
          module: "naming-plugin.ts",
          peer: "typescript-eslint",
          options: [{ selector: "variable", types: ["boolean"], format: ["PascalCase"] }],
        },
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/hone/naming-convention",
        detail: {
          kind: "oxlint-naming-options-typed",
          address: "name-off-its-casing#naming-convention",
        },
      },
    });
  });

  it.each([
    { edition: "2", module: /naming-convention[/\\]naming-plugin\.ts$/u },
    { edition: "3", module: /naming-convention[/\\]extended-naming-plugin\.ts$/u },
    { edition: "4", module: /naming-convention[/\\]extended-naming-plugin\.ts$/u },
  ] as const)("names the module edition $edition reaches", ({ edition, module }) => {
    const bound = createEdition(edition);
    assert(bound.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "name-off-its-casing#naming-convention",
        checkOptions: { kind: "piece" },
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "name" },
        pieceRoot: "/hone/naming-convention",
        settings: {
          rule: "naming-convention",
          pluginNamespace: "hone-name-off-its-casing-naming-convention",
          module: "naming-plugin.ts",
          moduleByEdition: { "3": "extended-naming-plugin.ts" },
        },
        settingValues: {},
        edition: bound.value,
      },
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        kind: "plugin",
        id: "hone-name-off-its-casing-naming-convention/naming-convention",
        namespace: "hone-name-off-its-casing-naming-convention",
        module: expect.stringMatching(module),
        options: [],
      },
    });
  });

  it("refuses a per-edition module that is not a module file", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "name-off-its-casing#naming-convention",
        checkOptions: { kind: "piece" },
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "name" },
        pieceRoot: "/hone/naming-convention",
        settings: {
          rule: "naming-convention",
          pluginNamespace: "hone-name-off-its-casing-naming-convention",
          module: "naming-plugin.ts",
          moduleByEdition: { "3": "../extended-naming-plugin.md" },
        },
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/hone/naming-convention",
        detail: {
          kind: "settings-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["moduleByEdition", "3"],
              refusal: { kind: "text-misformed", form: "piece-module" },
            },
          ],
        },
      },
    });
  });

  it("refuses Hone's binding whose plugin namespace is off the namespace shape, naming the piece", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "name-off-its-casing#naming-convention",
        checkOptions: { kind: "piece" },
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "name" },
        pieceRoot: "/hone/naming-convention",
        settings: {
          rule: "naming-convention",
          pluginNamespace: "Acme",
          module: "naming-plugin.ts",
        },
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/hone/naming-convention",
        detail: {
          kind: "settings-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["pluginNamespace"],
              refusal: { kind: "text-misformed", form: "catalogue-name" },
            },
          ],
        },
      },
    });
  });

  it("selects a rule that needs types, with its options, for a team's piece that reuses it", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "acme/unhandled-promise#floating-promise",
        checkOptions: { kind: "piece" },
        engine: "oxlint",
        ruleSet: { name: acme.value },
        anchor: { kind: "keyword", keyword: "await" },
        pieceRoot: "/repo/acme/floating-promise",
        settings: { rule: "typescript/no-floating-promises", options: [{ ignoreVoid: false }] },
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        kind: "typed",
        id: "typescript/no-floating-promises",
        options: [{ ignoreVoid: false }],
      },
    });
  });
});

describe("readRule, for a piece that leaves reports out", () => {
  it.each([
    { kind: "typed", id: "typescript/no-unsafe-assignment" },
    { kind: "native", id: "typescript/no-explicit-any" },
  ] as const)("carries what a $kind rule leaves out", ({ kind, id }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "untyped-value#assigned-any",
        checkOptions: { kind: "piece" },
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "any" },
        pieceRoot: "/hone/assigned-any",
        settings: { rule: id, leavesOut: "asymmetric-matchers" },
        settingValues: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: { kind, id, options: [], leavesOut: "asymmetric-matchers" },
    });
  });
});

describe("listTypedRules", () => {
  it("keeps only the rules that need types", () => {
    const rules = listTypedRules([NATIVE, TYPED]);

    expect(rules).toEqual([TYPED]);
  });
});

describe("listUntypedRules", () => {
  it("keeps only the rules that need no types", () => {
    const rules = listUntypedRules([NATIVE, TYPED]);

    expect(rules).toEqual([NATIVE]);
  });
});

describe("mapRulesToTypeNeed", () => {
  it.each<{
    readonly name: string;
    readonly rules: readonly SelectedOxlintRule[];
    readonly typeNeed: string;
  }>([
    { name: "one of them reads types", rules: [NATIVE, TYPED], typeNeed: "needs-types" },
    { name: "none of them reads types", rules: [NATIVE], typeNeed: "needs-no-types" },
  ])("gives $typeNeed when $name", ({ rules, typeNeed }) => {
    const need = mapRulesToTypeNeed(rules);

    expect(need).toBe(typeNeed);
  });
});

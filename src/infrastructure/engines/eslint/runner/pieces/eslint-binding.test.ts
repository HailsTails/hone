import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import type { LintCheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { createEslintBindings } from "./eslint-binding.ts";
import { createEslintPieceSettings } from "./eslint-piece-settings.ts";

describe("createEslintBindings", () => {
  it("gives each ESLint binding with its piece's typed settings, and leaves a binding of another engine out", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const eslintBinding = {
      address: "authored-class-or-this#class-keyword",
      ruleSet: TOOL_RULE_SET,
      engine: "eslint",
      anchor: { kind: "file" },
      pieceRoot: "/install/eslint/authored-class-or-this/class-keyword",
      settings: { pluginNamespace: "hone", pluginModule: "plugin.ts", rule: "no-class-authoring" },
      checkOptions: { kind: "piece" },
      settingValues: {},
      edition: firstEdition.value,
    } as const;
    const walkerBinding = {
      address: "rebinding#test-body",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/rebinding/test-body",
      settings: { module: "piece.ts" },
      settingValues: {},
      edition: firstEdition.value,
    } as const;

    const created = createEslintBindings({ bindings: [walkerBinding, eslintBinding] });

    expect(created).toStrictEqual({
      outcome: "ok",
      value: [
        {
          binding: eslintBinding,
          settings: {
            pluginNamespace: "hone",
            pluginModule: "plugin.ts",
            rule: "no-class-authoring",
          },
        },
      ],
    });
  });

  it("refuses an ESLint binding whose settings are not an ESLint piece's, naming its piece and why", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = { module: "skipped-tests.ts" };
    const refused = createEslintPieceSettings({ settings, edition: firstEdition.value });
    assert(refused.outcome === "failed");

    const created = createEslintBindings({
      bindings: [
        {
          address: "test-switched-off#skipped-tests",
          ruleSet: TOOL_RULE_SET,
          engine: "eslint",
          anchor: { kind: "file" },
          pieceRoot: "/install/eslint/test-switched-off/skipped-tests",
          settings,
          checkOptions: { kind: "piece" },
          settingValues: {},
          edition: firstEdition.value,
        },
      ],
    });

    expect(created).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/install/eslint/test-switched-off/skipped-tests",
        detail: refused.error,
      },
    });
  });

  const createNamingBinding = (request: {
    readonly edition: Edition;
    readonly settings: LintCheckBinding["settings"];
  }): LintCheckBinding => ({
    address: "team-only#names",
    ruleSet: TOOL_RULE_SET,
    engine: "eslint",
    anchor: { kind: "file" },
    pieceRoot: "/repo/rules/names",
    checkOptions: { kind: "piece" },
    settingValues: {},
    ...request,
  });

  it("refuses a binding whose reused naming rule filters by type only from its own edition, naming its piece and the rule", () => {
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const binding = createNamingBinding({
      edition: secondEdition.value,
      settings: {
        pluginNamespace: "team",
        reuses: "typescript-eslint",
        rule: "naming-convention",
        options: [{ selector: "variable", format: ["PascalCase"] }],
        optionsByEdition: {
          "2": [{ selector: "variable", types: ["boolean"], format: ["PascalCase"] }],
        },
      },
    });

    const created = createEslintBindings({ bindings: [binding] });

    expect(created).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/repo/rules/names",
        detail: {
          kind: "rule-needs-types",
          reuses: "typescript-eslint",
          rule: "naming-convention",
        },
      },
    });
  });

  it("refuses a binding whose reused naming rule filters by type, naming its piece and the rule", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = createNamingBinding({
      edition: firstEdition.value,
      settings: {
        pluginNamespace: "team",
        reuses: "typescript-eslint",
        rule: "naming-convention",
        options: [{ selector: "variable", types: ["boolean"], format: ["PascalCase"] }],
      },
    });

    const created = createEslintBindings({ bindings: [binding] });

    expect(created).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/repo/rules/names",
        detail: {
          kind: "rule-needs-types",
          reuses: "typescript-eslint",
          rule: "naming-convention",
        },
      },
    });
  });

  it("refuses a binding whose naming rule filters by type at the edition that reuses the extended rule, naming its piece and the rule", () => {
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const binding = createNamingBinding({
      edition: thirdEdition.value,
      settings: {
        pluginNamespace: "team",
        reuses: "typescript-eslint",
        reusesByEdition: { "3": "typescript-eslint-extended" },
        rule: "naming-convention",
        options: [{ selector: "variable", types: ["boolean"], format: ["PascalCase"] }],
      },
    });

    const created = createEslintBindings({ bindings: [binding] });

    expect(created).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/repo/rules/names",
        detail: {
          kind: "rule-needs-types",
          reuses: "typescript-eslint-extended",
          rule: "naming-convention",
        },
      },
    });
  });

  it("gives a binding whose own plugin's rule shares the naming rule's name and option", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = {
      pluginNamespace: "team",
      pluginModule: "plugin.ts",
      rule: "naming-convention",
      options: [{ types: ["boolean"] }],
    };
    const binding = createNamingBinding({ edition: firstEdition.value, settings });

    const created = createEslintBindings({ bindings: [binding] });

    expect(created).toStrictEqual({ outcome: "ok", value: [{ binding, settings }] });
  });
});

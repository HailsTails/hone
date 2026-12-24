import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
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
});

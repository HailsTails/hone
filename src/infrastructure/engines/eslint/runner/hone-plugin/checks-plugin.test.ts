import { assert, describe, expect, it } from "vitest";

import type { Engine } from "../../../../../domain/language-layer/symptom-catalogue.ts";
import testModifiers from "../../../protocol/plugin-rules/test-modifiers.ts";
import {
  eslintPluginModuleSchema,
  type LoadedEslintPlugin,
} from "../pieces/eslint-plugin-schema.ts";
import type { PluginCheck } from "./check-rule-id.ts";
import { createChecksPlugin } from "./checks-plugin.ts";

const ESLINT: Engine = { name: "eslint" };

const SKIPPED_TESTS_CHECK: PluginCheck = {
  name: "skipped-tests",
  symptom: { ruleSet: "hone", name: "test-switched-off", title: "Test switched off" },
  engines: [ESLINT],
};

const NON_NULL_ASSERTIONS_CHECK: PluginCheck = {
  name: "non-null-assertions",
  symptom: { ruleSet: "hone", name: "claimed-type", title: "Claimed type" },
  engines: [ESLINT],
};

const PARAMETER_COUNT_CHECK: PluginCheck = {
  name: "parameter-count",
  symptom: { ruleSet: "hone", name: "positional-parameters", title: "Positional parameters" },
  engines: [ESLINT],
};

const createsNoVisitor = () => ({});

const restrictedSyntaxPlugin: LoadedEslintPlugin = {
  rules: { "no-restricted-syntax": { meta: { type: "suggestion" }, create: createsNoVisitor } },
};

const testModifiersPlugin = eslintPluginModuleSchema.parse({ default: testModifiers }).default;

const maxParamsPlugin: LoadedEslintPlugin = {
  rules: { "max-params": { meta: { type: "suggestion" }, create: createsNoVisitor } },
};

const NON_NULL_ASSERTIONS_SOURCE = {
  pieceFile: "/install/eslint/claimed-type/non-null-assertions/piece.json",
  check: NON_NULL_ASSERTIONS_CHECK,
  ruleName: "no-restricted-syntax",
  plugin: restrictedSyntaxPlugin,
};

const SKIPPED_TESTS_SOURCE = {
  pieceFile: "/install/eslint/test-switched-off/skipped-tests/piece.json",
  check: SKIPPED_TESTS_CHECK,
  ruleName: "skipped-tests",
  plugin: testModifiersPlugin,
};

const PARAMETER_COUNT_SOURCE = {
  pieceFile: "/install/eslint/positional-parameters/parameter-count/piece.json",
  check: PARAMETER_COUNT_CHECK,
  ruleName: "max-params",
  plugin: maxParamsPlugin,
};

const PLUGIN = createChecksPlugin({
  sources: [NON_NULL_ASSERTIONS_SOURCE, SKIPPED_TESTS_SOURCE, PARAMETER_COUNT_SOURCE],
});

describe("createChecksPlugin", () => {
  it("holds one rule for each check on ESLint, named <symptom>#<check>, and none for a check that runs elsewhere", () => {
    expect(PLUGIN).toEqual({
      outcome: "ok",
      value: {
        meta: { name: "@hailstails/hone/eslint-plugin", version: "0.0.0-local" },
        rules: {
          "test-switched-off#skipped-tests": expect.anything(),
          "claimed-type#non-null-assertions": expect.anything(),
          "positional-parameters#parameter-count": expect.anything(),
        },
      },
    });
  });

  it("gives each rule the meta of the piece's rule it runs, its messages under the symptom's title", () => {
    assert(PLUGIN.outcome === "ok");

    const rule = PLUGIN.value.rules["test-switched-off#skipped-tests"];

    expect(rule).toEqual({
      meta: {
        type: "problem",
        docs: { description: "Disallow skipped tests" },
        schema: [{ enum: ["conditional-and-todo"] }],
        messages: {
          modifiedTest: "Test switched off: remove the skip so the test runs, or delete the test.",
        },
      },
      create: expect.any(Function),
    });
  });

  it("fails naming the piece file and rule a piece's plugin module does not hold", () => {
    const checksPlugin = createChecksPlugin({
      sources: [{ ...SKIPPED_TESTS_SOURCE, plugin: maxParamsPlugin }],
    });

    expect(checksPlugin).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-unbuilt",
        pieceFile: "/install/eslint/test-switched-off/skipped-tests/piece.json",
        fault: { kind: "piece-rule-missing", rule: "skipped-tests" },
      },
    });
  });
});

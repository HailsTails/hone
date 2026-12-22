import { assert, describe, expect, it } from "vitest";

import type { NameEndingOptions } from "../../../../domain/rule-set/check-options.ts";
import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../domain/rule-set/create-rule-set-name.ts";
import { mapNameEndingsToRestrictions } from "../../protocol/plugin-settings/restricted-syntax-options.ts";
import { readRule } from "./selected-rule.ts";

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
        checkSettings: {},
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
        checkSettings: {},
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
        checkSettings: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/repo/acme/skipped-tests",
        detail: expect.any(String),
      },
    });
  });

  it("selects the shared syntax plugin's rule with one restriction for each name ending", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const checkOptions: NameEndingOptions = {
      kind: "name-endings",
      endings: [{ word: "From", notEndingIn: [] }],
    };
    const restrictions = mapNameEndingsToRestrictions(checkOptions);

    const selected = readRule({
      binding: {
        address: "name-off-the-vocabulary#name-ending",
        checkOptions,
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "identifier" },
        pieceRoot: "/hone/runner",
        settings: {
          rule: "no-restricted-syntax",
          pluginNamespace: "hone-name-off-the-vocabulary-name-ending",
          module: "restricted-syntax-plugin.ts",
        },
        checkSettings: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        kind: "plugin",
        id: "hone-name-off-the-vocabulary-name-ending/no-restricted-syntax",
        namespace: "hone-name-off-the-vocabulary-name-ending",
        module: expect.stringMatching(/runner[/\\]restricted-syntax-plugin\.ts$/u),
        options: restrictions,
      },
    });
  });
});

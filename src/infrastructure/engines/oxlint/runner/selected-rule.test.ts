import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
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

  it("selects the shared naming plugin's name-ending rule with the endings it was given", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const selected = readRule({
      binding: {
        address: "name-off-the-vocabulary#name-ending",
        checkOptions: { kind: "name-endings", endings: [{ word: "From", notEndingIn: [] }] },
        engine: "oxlint",
        ruleSet: TOOL_RULE_SET,
        anchor: { kind: "keyword", keyword: "identifier" },
        pieceRoot: "/hone/naming-convention",
        settings: {
          rule: "name-ending",
          pluginNamespace: "hone-name-off-its-casing-naming-convention",
          module: "naming-plugin.ts",
          peer: "typescript-eslint",
        },
        checkSettings: {},
        edition: firstEdition.value,
      },
    });

    expect(selected).toEqual({
      outcome: "ok",
      value: {
        kind: "plugin",
        id: "hone-name-off-its-casing-naming-convention/name-ending",
        namespace: "hone-name-off-its-casing-naming-convention",
        peerFolder: "/hone/naming-convention",
        module: expect.stringMatching(/naming-convention[/\\]naming-plugin\.ts$/u),
        options: [
          { selector: "variable", modifiers: ["destructured"], format: null },
          {
            selector: "function",
            format: null,
            custom: { regex: "[a-z0-9](?:From)$", match: false },
          },
          {
            selector: "variable",
            format: null,
            custom: { regex: "[a-z0-9](?:From)$", match: false },
          },
        ],
      },
    });
  });
});

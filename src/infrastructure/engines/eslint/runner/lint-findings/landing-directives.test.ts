import { assert, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/rule-set-facts.ts";
import { mapLandingToEslintDirectives } from "./landing-directives.ts";

it.each([
  { closing: [], extent: "to-end-of-file" },
  { closing: [{ text: "/* eslint-enable */", line: 9, column: 1 }], extent: "lines" },
] as const)(
  "reads a landing disable naming the check's rule as reaching $extent, attributed to the check",
  ({ closing, extent }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const orderTest = createRepoPath("src/order.test.ts");
    assert(orderTest.outcome === "ok");
    const disable = "/* eslint-disable hone/test-switched-off#skipped-tests */";
    const comments = [{ text: disable, line: 1, column: 1 }, ...closing];
    const binding = {
      checkOptions: { kind: "skipped-tests", coverage: "skips-and-fixmes" },
      address: "test-switched-off#skipped-tests",
      ruleSet: TOOL_RULE_SET,
      engine: "eslint",
      anchor: { kind: "file" },
      pieceRoot: "/install/eslint/test-switched-off/skipped-tests",
      settings: {
        pluginNamespace: "hone-test-switched-off",
        pluginModule: "rules/test-modifiers.ts",
        rule: "skipped-tests",
      },
      settingValues: {},
      edition: firstEdition.value,
    } as const;
    const check = {
      name: "skipped-tests",
      symptom: { ruleSet: TOOL_RULE_SET, name: "test-switched-off", title: "Test switched off" },
      engines: [{ name: "eslint" }],
      review: { pointFiles: [], lenses: [] },
    } as const;

    const read = mapLandingToEslintDirectives({
      file: orderTest.value,
      comments,
      bindings: [binding],
      checks: [check],
    });

    expect(read).toEqual({
      outcome: "ok",
      value: [
        {
          kind: "inline-disable",
          check: "test-switched-off#skipped-tests",
          file: "src/order.test.ts",
          line: 1,
          text: disable,
          reach: "one-check",
          extent,
        },
      ],
    });
  },
);

it("refuses to attribute a landing's directives when an ESLint binding's settings are not an ESLint piece's", () => {
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const orderTest = createRepoPath("src/order.test.ts");
  assert(orderTest.outcome === "ok");
  const disable = "/* eslint-disable hone/test-switched-off#skipped-tests */";
  const binding = {
    checkOptions: { kind: "skipped-tests", coverage: "skips-and-fixmes" },
    address: "test-switched-off#skipped-tests",
    ruleSet: TOOL_RULE_SET,
    engine: "eslint",
    anchor: { kind: "file" },
    pieceRoot: "/install/eslint/test-switched-off/skipped-tests",
    settings: { module: "skipped-tests.ts" },
    settingValues: {},
    edition: firstEdition.value,
  } as const;
  const check = {
    name: "skipped-tests",
    symptom: { ruleSet: TOOL_RULE_SET, name: "test-switched-off", title: "Test switched off" },
    engines: [{ name: "eslint" }],
    review: { pointFiles: [], lenses: [] },
  } as const;

  const read = mapLandingToEslintDirectives({
    file: orderTest.value,
    comments: [{ text: disable, line: 1, column: 1 }],
    bindings: [binding],
    checks: [check],
  });

  expect(read).toEqual({ outcome: "failed", error: "unattributed" });
});

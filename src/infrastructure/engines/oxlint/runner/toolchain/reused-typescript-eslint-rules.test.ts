import { assert, describe, expect, it } from "vitest";

import { reusedTypescriptEslintRules } from "./reused-typescript-eslint-rules.ts";

describe("reusedTypescriptEslintRules", () => {
  it.each(["max-params", "naming-convention", "no-extraneous-class"])(
    "provides the %s rule and its create function",
    (name) => {
      const { rules } = reusedTypescriptEslintRules;

      const rule = rules[name];

      assert.isDefined(rule);

      expect(rule.meta).toEqual(expect.any(Object));
      expect(rule.create).toEqual(expect.any(Function));
    },
  );
});

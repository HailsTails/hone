import { expect, it } from "vitest";

import { reusedTypescriptEslintRules } from "../../runner/toolchain/reused-typescript-eslint-rules.ts";
import plugin from "./oxlint-plugin.ts";

it("provides typescript-eslint's reused rule to Oxlint under its rule name", () => {
  const reused = reusedTypescriptEslintRules.rules["no-extraneous-class"];

  const rule = plugin.rules["no-extraneous-class"];

  expect(rule).toBe(reused);
});

import { assert, describe, expect, it } from "vitest";

import { reusedTypescriptEslintRules } from "./infrastructure/engines/oxlint/runner/toolchain/reused-typescript-eslint-rules.ts";
import extended from "./reused-typescript-eslint-extended-rules.ts";

describe("the reused typescript-eslint extended rules entry", () => {
  it("gives only typescript-eslint's naming rule, with its own fields, listening for the names it skips", () => {
    const upstream = reusedTypescriptEslintRules.rules["naming-convention"];
    assert.isDefined(upstream);

    const naming = extended.rules["naming-convention"];

    assert.isDefined(naming);
    expect(extended).toStrictEqual({
      rules: { "naming-convention": { ...upstream, create: naming.create } },
    });
    expect(naming.create).not.toBe(upstream.create);
  });
});

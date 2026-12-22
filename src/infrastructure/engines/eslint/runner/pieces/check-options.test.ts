import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { readEslintCheckOptions } from "./check-options.ts";

describe("readEslintCheckOptions", () => {
  it("maps assertion-aware module patching to call and write targets", () => {
    const edition = createEdition("4");
    assert(edition.outcome === "ok");

    const options = readEslintCheckOptions({
      edition: edition.value,
      settings: {
        reuses: "eslint",
        pluginNamespace: "hone-module-patch",
        rule: "no-restricted-syntax",
      },
      checkOptions: { kind: "assertion-operands", check: "module-mock-call" },
    });

    expect(options).toEqual([
      expect.stringMatching(/^CallExpression/u),
      expect.stringMatching(/^AssignmentExpression/u),
      expect.stringMatching(/^UpdateExpression/u),
      expect.stringMatching(/^UnaryExpression\[operator='delete'\]/u),
    ]);
  });

  it("maps Hone's parameter policy to ESLint's rule arguments", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const edition = firstEdition.value;

    const options = readEslintCheckOptions({
      edition,
      settings: { pluginModule: "max-params.ts", pluginNamespace: "hone", rule: "max-params" },
      checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
    });

    expect(options).toEqual([{ max: 2, countVoidThis: true }]);
  });
});

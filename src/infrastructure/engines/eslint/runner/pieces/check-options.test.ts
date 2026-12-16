import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { readEslintCheckOptions } from "./check-options.ts";

describe("readEslintCheckOptions", () => {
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

  it("hands typescript-eslint's naming rule a pattern that rejects the name endings it was given", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const edition = firstEdition.value;

    const options = readEslintCheckOptions({
      edition,
      settings: {
        pluginNamespace: "hone-name-ending",
        reuses: "typescript-eslint",
        rule: "naming-convention",
      },
      checkOptions: { kind: "name-endings", endings: [{ word: "At", notEndingIn: [] }] },
    });

    expect(options).toEqual([
      { selector: "variable", modifiers: ["destructured"], format: null },
      { selector: "function", format: null, custom: { regex: "[a-z0-9](?:At)$", match: false } },
      { selector: "variable", format: null, custom: { regex: "[a-z0-9](?:At)$", match: false } },
    ]);
  });
});

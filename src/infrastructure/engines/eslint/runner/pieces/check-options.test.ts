import { assert, describe, expect, it } from "vitest";

import type { NameEndingOptions } from "../../../../../domain/rule-set/check-options.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { mapNameEndingsToRestrictions } from "../../../protocol/plugin-settings/restricted-syntax-options.ts";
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

  it("hands ESLint's syntax rule one restriction for each name ending it was given", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const edition = firstEdition.value;
    const checkOptions: NameEndingOptions = {
      kind: "name-endings",
      endings: [{ word: "At", notEndingIn: [] }],
    };
    const restrictions = mapNameEndingsToRestrictions(checkOptions);

    const options = readEslintCheckOptions({
      edition,
      settings: {
        pluginNamespace: "hone-name-ending",
        reuses: "eslint",
        rule: "no-restricted-syntax",
      },
      checkOptions,
    });

    expect(options).toEqual(restrictions);
  });
});

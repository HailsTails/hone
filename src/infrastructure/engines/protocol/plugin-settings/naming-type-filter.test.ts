import { describe, expect, it } from "vitest";

import { mapRuleOptionsToTypeNeed } from "./naming-type-filter.ts";

describe("mapRuleOptionsToTypeNeed", () => {
  it.each([
    {
      title: "a naming selector filtered by type",
      rule: "naming-convention",
      options: [
        { selector: "default", format: ["camelCase"] },
        { selector: "variable", types: ["boolean"], format: ["PascalCase"] },
      ],
      need: "needs-types",
    },
    {
      title: "naming selectors with no type filter",
      rule: "naming-convention",
      options: [{ selector: "default", format: ["camelCase"] }],
      need: "needs-no-types",
    },
    {
      title: "another rule with an option of the same name",
      rule: "no-restricted-types",
      options: [{ types: ["Buffer"] }],
      need: "needs-no-types",
    },
    {
      title: "options that hold no object",
      rule: "naming-convention",
      options: ["types", null],
      need: "needs-no-types",
    },
  ] as const)("says $need for $title", ({ rule, options, need }) => {
    const mapped = mapRuleOptionsToTypeNeed({ rule, options });

    expect(mapped).toBe(need);
  });
});

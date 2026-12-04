import { describe, expect, it } from "vitest";

import { DEFAULT_TEST_FILES, folderScope, isRuleSetName } from "./walker.ts";

describe("the walker entry's folderScope", () => {
  it("calls a file under a generated folder generated", () => {
    const scope = folderScope({ file: "packages/web/node_modules/astro/styles.css" });

    expect(scope).toBe("generated");
  });

  it("calls a file under the root vendor folder generated", () => {
    const scope = folderScope({ file: "vendor/lib/index.ts" });

    expect(scope).toBe("generated");
  });

  it("calls any other file authored", () => {
    const scope = folderScope({ file: "apps/storefront/src/theme.css" });

    expect(scope).toBe("authored");
  });
});

describe("the walker entry's isRuleSetName", () => {
  it("accepts a lowercase name a team gives its rule set", () => {
    const isRuleSet = isRuleSetName("acme-web");

    expect(isRuleSet).toBe(true);
  });

  it("refuses a name that does not start with a lowercase letter", () => {
    const isRuleSet = isRuleSetName("Acme");

    expect(isRuleSet).toBe(false);
  });
});

describe("the walker entry's DEFAULT_TEST_FILES", () => {
  it("counts .test and .spec files as tests, under no folder", () => {
    expect(DEFAULT_TEST_FILES).toEqual({
      suffixes: ["test", "spec"],
      folders: [],
      integrationSuffixes: ["integration"],
    });
  });
});

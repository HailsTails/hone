import { assert, describe, expect, it } from "vitest";

import {
  DEFAULT_TEST_FILES,
  isEdition,
  isRuleSetName,
  mapEditionToReach,
  mapFileToFolderScope,
  readCheckSetting,
} from "./walker.ts";

describe("the walker entry's mapFileToFolderScope", () => {
  it("calls a file under a generated folder generated", () => {
    const scope = mapFileToFolderScope({ file: "packages/web/node_modules/astro/styles.css" });

    expect(scope).toBe("generated");
  });

  it("calls a file under the root vendor folder generated", () => {
    const scope = mapFileToFolderScope({ file: "vendor/lib/index.ts" });

    expect(scope).toBe("generated");
  });

  it("calls any other file authored", () => {
    const scope = mapFileToFolderScope({ file: "apps/storefront/src/theme.css" });

    expect(scope).toBe("authored");
  });
});

describe("the walker entry's mapEditionToReach", () => {
  it("reaches a check introduced in an earlier edition", () => {
    const edition = "3";
    assert(isEdition(edition));

    const reach = mapEditionToReach({ edition, introducedIn: "2" });

    expect(reach).toBe("reached");
  });

  it("does not reach a check introduced in a later edition", () => {
    const edition = "2";
    assert(isEdition(edition));

    const reach = mapEditionToReach({ edition, introducedIn: "3" });

    expect(reach).toBe("not-reached");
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

describe("the walker entry's readCheckSetting", () => {
  it("reads a setting the check declares, as the kind asked for", () => {
    const edition = "1";
    assert(isEdition(edition));
    const binding = {
      address: "untracked-escape#directive-pointers",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/directive-pointers",
      settings: { module: "comments-directives.ts" },
      settingValues: { trackerPatterns: { kind: "pattern-list", value: [/^\(OPS-\d+\)$/u] } },
      edition,
    } as const;

    const read = readCheckSetting({ binding, name: "trackerPatterns", kind: "pattern-list" });

    expect(read).toEqual({ outcome: "ok", value: [/^\(OPS-\d+\)$/u] });
  });
});

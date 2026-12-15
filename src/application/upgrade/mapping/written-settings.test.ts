import { describe, expect, it } from "vitest";

import type { SettingsFile } from "../../../domain/settings/settings-file.ts";
import { createWrittenSettingsFile } from "./written-settings.ts";

const MAPPED: SettingsFile = {
  exclude: [],
  ruleSets: [],
  checks: [],
  checkSettings: [],
  forfeiture: "this-run",
  forfeitureOverrides: [],
  reportOutput: "counts",
  checkEditions: "pinned",
  eslintConfigLookup: { lookup: "detected" },
  eslintConfigRoots: [],
  conventions: {
    conventions: {
      generated: [],
      layers: [],
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
      fixtures: [],
    },
    declared: [],
  },
};

describe("createWrittenSettingsFile", () => {
  it("writes the mapped settings with the mjs projection and no target", () => {
    const written = createWrittenSettingsFile(MAPPED);

    expect(written).toStrictEqual({ ...MAPPED, eslintProjectionKind: "mjs", target: undefined });
  });
});

import { describe, expect, it } from "vitest";

import type { SettingsFile } from "../../../domain/settings/settings-file.ts";
import { createWrittenSettingsFile } from "./written-settings.ts";

describe("createWrittenSettingsFile", () => {
  it("writes the mapped settings with the mjs projection and no target", () => {
    const mapped: SettingsFile = {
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
          casing: [],
          vendored: [],
        },
        declared: [],
      },
    };

    const written = createWrittenSettingsFile(mapped);

    expect(written).toStrictEqual({ ...mapped, eslintProjectionKind: "mjs", target: undefined });
  });
});

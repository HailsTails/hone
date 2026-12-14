import { describe, expect, it } from "vitest";

import { createToolPaths } from "./tool-paths.ts";

describe("createToolPaths", () => {
  it("names the records folder and the version 1 settings and exceptions paths at the repository root", () => {
    const paths = createToolPaths();

    expect(paths).toEqual({
      outcome: "ok",
      value: {
        recordsFolder: "hone-records",
        versionOneSettingsFile: "disciplines.json",
        exceptionsFile: "discipline-exceptions.json",
        exceptionsFolder: "discipline-exceptions",
      },
    });
  });
});

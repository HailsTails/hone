import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import { mapConventionFolderUntrackedToFields } from "./convention-folder-untracked-fields.ts";

describe("mapConventionFolderUntrackedToFields", () => {
  it("gives the untracked folder, then the key and the settings file the run read", () => {
    const paths = { folder: "packages/Web", settingsFile: "config/hone.config.json" };
    assert(areRepoPaths(paths));

    const fields = mapConventionFolderUntrackedToFields({ key: "casing", ...paths });

    expect(fields).toStrictEqual([
      "packages/Web:",
      expect.stringMatching(/\bcasing\b.*\bconfig\/hone\.config\.json$/u),
    ]);
  });
});

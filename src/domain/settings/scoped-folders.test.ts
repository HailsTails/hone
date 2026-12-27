import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../repository/repo-paths.ts";
import { mapConventionsToScopedFolders } from "./scoped-folders.ts";

describe("mapConventionsToScopedFolders", () => {
  it("gives every folder the casing entries list with its key, leaving out the repository root", () => {
    const paths = { web: "web", ui: "packages/ui" };
    assert(areRepoPaths(paths));

    const scoped = mapConventionsToScopedFolders({
      casing: [
        { folders: [".", paths.web], files: ["PascalCase"] },
        { folders: [paths.ui], files: ["kebab-case"] },
      ],
    });

    expect(scoped).toEqual([
      { key: "casing", folder: "web" },
      { key: "casing", folder: "packages/ui" },
    ]);
  });
});

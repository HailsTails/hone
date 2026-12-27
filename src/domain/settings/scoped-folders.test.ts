import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../repository/repo-paths.ts";
import { mapConventionsToScopedFolders } from "./scoped-folders.ts";
import { DEFAULT_TEST_FILES } from "./test-files.ts";

describe("mapConventionsToScopedFolders", () => {
  it("gives every folder a test files, fixtures, casing or vendored entry lists with its key, leaving out the repository root", () => {
    const paths = { api: "api", web: "web", ui: "packages/ui", data: "data", sdk: "vendor/sdk" };
    assert(areRepoPaths(paths));

    const scoped = mapConventionsToScopedFolders({
      testFiles: {
        ...DEFAULT_TEST_FILES,
        inFolders: [{ ...DEFAULT_TEST_FILES, within: paths.api }],
      },
      fixtures: [{ folders: [".", paths.data], names: [] }],
      casing: [
        { folders: [".", paths.web], files: ["PascalCase"] },
        { folders: [paths.ui], files: ["kebab-case"] },
      ],
      vendored: [{ folder: paths.sdk, outsideParty: "acme", version: "2.1.0" }],
    });

    expect(scoped).toEqual([
      { key: "testFiles", folder: "api" },
      { key: "fixtures", folder: "data" },
      { key: "casing", folder: "web" },
      { key: "casing", folder: "packages/ui" },
      { key: "vendored", folder: "vendor/sdk" },
    ]);
  });
});

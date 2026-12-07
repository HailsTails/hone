import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import {
  configuredDirectoriesOf,
  outsideNestedRepositories,
  packageConfigFilesOf,
} from "./checks-config-roots.ts";

const TRACKED = [
  "eslint.config.mjs",
  "package.json",
  "packages/a/eslint.config.js",
  "packages/a/eslint.config.mjs",
  "packages/a/src/a.ts",
  "packages/b/tools/eslint.config.ts",
] as const;

describe("configuredDirectoriesOf", () => {
  it("names every directory holding an ESLint config, the repository root as an empty name, when each file looks up its nearest config", () => {
    const tracked = everyOk({ entries: TRACKED, resolve: (text) => createRepoPath(text) });
    assert(tracked.outcome === "ok");

    const configuredDirectories = configuredDirectoriesOf({
      trackedPaths: tracked.value,
      lookup: "nearest-to-file",
    });

    expect(configuredDirectories).toEqual(["", "packages/a", "packages/a", "packages/b/tools"]);
  });

  it("names none when only the repository root's config is looked up", () => {
    const tracked = everyOk({ entries: TRACKED, resolve: (text) => createRepoPath(text) });
    assert(tracked.outcome === "ok");

    const configuredDirectories = configuredDirectoriesOf({
      trackedPaths: tracked.value,
      lookup: "repository-root",
    });

    expect(configuredDirectories).toEqual([]);
  });
});

describe("packageConfigFilesOf", () => {
  it("names each ESLint config below the repository root, and not the one at the root", () => {
    const tracked = everyOk({ entries: TRACKED, resolve: (text) => createRepoPath(text) });
    assert(tracked.outcome === "ok");

    const packageConfigFiles = packageConfigFilesOf({
      trackedPaths: tracked.value,
      lookup: "nearest-to-file",
      nestedRepositories: [],
    });

    expect(packageConfigFiles).toEqual([
      "packages/a/eslint.config.js",
      "packages/a/eslint.config.mjs",
      "packages/b/tools/eslint.config.ts",
    ]);
  });

  it("names none for a root-only lookup", () => {
    const tracked = everyOk({ entries: TRACKED, resolve: (text) => createRepoPath(text) });
    assert(tracked.outcome === "ok");

    const packageConfigFiles = packageConfigFilesOf({
      trackedPaths: tracked.value,
      lookup: "repository-root",
      nestedRepositories: [],
    });

    expect(packageConfigFiles).toEqual([]);
  });

  it("leaves out an ESLint config inside a nested repository, which belongs to that repository", () => {
    const tracked = everyOk({ entries: TRACKED, resolve: (text) => createRepoPath(text) });
    assert(tracked.outcome === "ok");

    const packageConfigFiles = packageConfigFilesOf({
      trackedPaths: tracked.value,
      lookup: "nearest-to-file",
      nestedRepositories: ["packages/a"],
    });

    expect(packageConfigFiles).toEqual(["packages/b/tools/eslint.config.ts"]);
  });
});

describe("outsideNestedRepositories", () => {
  it("keeps the folders outside every nested repository, and not the nested repository itself, a folder inside it, or one that only shares its prefix", () => {
    const outside = outsideNestedRepositories({
      directories: ["vendor/lib", "vendor/lib/tools", "vendor/library", "packages/a"],
      nestedRepositories: ["vendor/lib"],
    });

    expect(outside).toEqual(["vendor/library", "packages/a"]);
  });
});

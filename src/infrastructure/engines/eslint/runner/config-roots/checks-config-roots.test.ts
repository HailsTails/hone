import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createConfiguredDirectories, createPackageConfigFiles } from "./checks-config-roots.ts";

const TRACKED = [
  "eslint.config.mjs",
  "package.json",
  "packages/a/eslint.config.js",
  "packages/a/eslint.config.mjs",
  "packages/a/src/a.ts",
  "packages/b/tools/eslint.config.ts",
] as const;

describe("createConfiguredDirectories", () => {
  it("names every directory holding an ESLint config, the repository root as an empty name, when each file looks up its nearest config", () => {
    const tracked = everyOk({ entries: TRACKED, resolve: (text) => createRepoPath(text) });
    assert(tracked.outcome === "ok");

    const configuredDirectories = createConfiguredDirectories({
      trackedPaths: tracked.value,
      lookup: "nearest-to-file",
    });

    expect(configuredDirectories).toEqual(["", "packages/a", "packages/a", "packages/b/tools"]);
  });

  it("names none when only the repository root's config is looked up", () => {
    const tracked = everyOk({ entries: TRACKED, resolve: (text) => createRepoPath(text) });
    assert(tracked.outcome === "ok");

    const configuredDirectories = createConfiguredDirectories({
      trackedPaths: tracked.value,
      lookup: "repository-root",
    });

    expect(configuredDirectories).toEqual([]);
  });
});

describe("createPackageConfigFiles", () => {
  it("names each ESLint config below the repository root, and not the one at the root", () => {
    const tracked = everyOk({ entries: TRACKED, resolve: (text) => createRepoPath(text) });
    assert(tracked.outcome === "ok");

    const packageConfigFiles = createPackageConfigFiles({
      trackedPaths: tracked.value,
      lookup: "nearest-to-file",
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

    const packageConfigFiles = createPackageConfigFiles({
      trackedPaths: tracked.value,
      lookup: "repository-root",
    });

    expect(packageConfigFiles).toEqual([]);
  });
});

import { assert, describe, expect, it } from "vitest";

import type { OffBlock } from "../../../../../application/ports/engine/projection-steps.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import {
  type ConfigRoot,
  createConfigRoots,
  createOrphanedSliceDirectories,
  createNestedConfigurationFolders,
  createSliceOffBlocks,
  mapRootToSlicePath,
  createUnprojectedFolders,
} from "./projection-slices.ts";

const tracked = (paths: readonly string[]) => repoPathSchema.array().parse(paths);

const REPOSITORY: ConfigRoot = { placement: "repository" };
const PACKAGE_A = { placement: "package", directory: "packages/a" } as const;
const PACKAGE_B = { placement: "package", directory: "packages/b" } as const;

const createFilesBlock = (request: {
  readonly label: string;
  readonly files: readonly string[];
}): OffBlock => ({
  category: "file-records",
  label: request.label,
  ruleIds: ["hone/no-class-authoring"],
  scope: { kind: "files", files: tracked(request.files) },
});

const createEveryFileBlock = (request: { readonly label: string }): OffBlock => ({
  category: "repository-records",
  label: request.label,
  ruleIds: ["hone/no-class-authoring"],
  scope: { kind: "every-file" },
});

describe("createConfigRoots", () => {
  it("is only the repository root when no package carries its own eslint.config", () => {
    const configRoots = createConfigRoots({
      trackedPaths: tracked(["eslint.config.mjs", "src/a.ts", "package.json"]),
      settingsFile: "disciplines.json",
      declared: [],
      lookup: "nearest-to-file",
    });

    expect(configRoots).toEqual([REPOSITORY]);
  });

  it("adds each folder holding a tracked eslint.config file of any name ESLint looks up, in code-unit order", () => {
    const configRoots = createConfigRoots({
      trackedPaths: tracked([
        "packages/B/eslint.config.ts",
        "packages/a/eslint.config.mjs",
        "packages/a/tools/eslint.config.cjs",
        "packages/c/eslint.config.json",
      ]),
      settingsFile: "disciplines.json",
      declared: [],
      lookup: "nearest-to-file",
    });

    expect(configRoots).toEqual([
      REPOSITORY,
      { placement: "package", directory: "packages/B" },
      PACKAGE_A,
      { placement: "package", directory: "packages/a/tools" },
    ]);
  });

  it("adds a declared folder whose eslint.config a wrapper generates and git does not track, once", () => {
    const configRoots = createConfigRoots({
      trackedPaths: tracked(["packages/a/eslint.config.mjs", "packages/b/sku.config.ts"]),
      settingsFile: "disciplines.json",
      declared: tracked(["packages/b", "packages/a"]),
      lookup: "nearest-to-file",
    });

    expect(configRoots).toEqual([REPOSITORY, PACKAGE_A, PACKAGE_B]);
  });

  it("leaves out a folder inside another repository that has the settings file it is handed", () => {
    const configRoots = createConfigRoots({
      trackedPaths: tracked([
        "fixtures/consumer/hone.config.json",
        "fixtures/consumer/packages/a/eslint.config.mjs",
        "packages/a/eslint.config.mjs",
      ]),
      settingsFile: "hone.config.json",
      declared: [],
      lookup: "nearest-to-file",
    });

    expect(configRoots).toEqual([REPOSITORY, PACKAGE_A]);
  });

  it("leaves out a folder inside another repository that has its own disciplines.json", () => {
    const configRoots = createConfigRoots({
      trackedPaths: tracked([
        "fixtures/consumer/disciplines.json",
        "fixtures/consumer/eslint.config.mjs",
        "fixtures/consumer/packages/a/eslint.config.mjs",
        "packages/a/eslint.config.mjs",
      ]),
      settingsFile: "disciplines.json",
      declared: tracked(["fixtures/consumer/packages/b"]),
      lookup: "nearest-to-file",
    });

    expect(configRoots).toEqual([REPOSITORY, PACKAGE_A]);
  });

  it("counts only declared folders when ESLint resolves every file from the repository root's config", () => {
    const configRoots = createConfigRoots({
      trackedPaths: tracked(["packages/a/eslint.config.mjs", "packages/b/sku.config.ts"]),
      settingsFile: "disciplines.json",
      declared: tracked(["packages/b"]),
      lookup: "repository-root",
    });

    expect(configRoots).toEqual([REPOSITORY, PACKAGE_B]);
  });
});

describe("mapRootToSlicePath", () => {
  it("keeps the repository root's projection at the projection file it is handed", () => {
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");

    const slicePath = mapRootToSlicePath({
      root: REPOSITORY,
      projectionFile: projectionFile.value,
    });

    expect(slicePath).toBe("team.eslint.mjs");
  });

  it("writes a package's slice beside its eslint.config, named by the projection file it is handed", () => {
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");
    const projectionFile = createRepoPath("team.eslint.mjs");
    assert(projectionFile.outcome === "ok");

    const slicePath = mapRootToSlicePath({
      root: { placement: "package", directory: packagesA.value },
      projectionFile: projectionFile.value,
    });

    expect(slicePath).toBe("packages/a/team.eslint.mjs");
  });
});

describe("createSliceOffBlocks", () => {
  it("gives the repository root every off block unchanged", () => {
    const filesBlock = createFilesBlock({
      label: "authored-class-or-this#class-keyword",
      files: ["packages/a/src/old.ts", "src/old.ts"],
    });
    const everyFileBlock = createEveryFileBlock({ label: "authored-class-or-this#class-keyword" });

    const sliceOffBlocks = createSliceOffBlocks({
      root: REPOSITORY,
      offBlocks: [filesBlock, everyFileBlock],
    });

    expect(sliceOffBlocks).toEqual([filesBlock, everyFileBlock]);
  });

  it("gives a package only the files under it, with paths relative to the package, and every every-file block", () => {
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");
    const everyFileBlock = createEveryFileBlock({ label: "authored-class-or-this#class-keyword" });
    const offBlocks = [
      createFilesBlock({
        label: "authored-class-or-this#class-keyword",
        files: [
          "packages/a/src/old.ts",
          "packages/ab/src/old.ts",
          "src/old.ts",
          "packages/a/route/[id].ts",
        ],
      }),
      everyFileBlock,
    ];

    const sliceOffBlocks = createSliceOffBlocks({
      root: { placement: "package", directory: packagesA.value },
      offBlocks,
    });

    expect(sliceOffBlocks).toEqual([
      createFilesBlock({
        label: "authored-class-or-this#class-keyword",
        files: ["src/old.ts", "route/[id].ts"],
      }),
      everyFileBlock,
    ]);
  });

  it("keeps a block's files under a nested package in the enclosing package's slice too", () => {
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");
    const offBlocks = [
      createFilesBlock({
        label: "authored-class-or-this#class-keyword",
        files: ["packages/a/tools/old.ts"],
      }),
    ];

    const expectedOffBlocks = [
      createFilesBlock({ label: "authored-class-or-this#class-keyword", files: ["tools/old.ts"] }),
    ];

    const sliceOffBlocks = createSliceOffBlocks({
      root: { placement: "package", directory: packagesA.value },
      offBlocks,
    });

    expect(sliceOffBlocks).toEqual(expectedOffBlocks);
  });

  it("drops a block left with no files under the package", () => {
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");
    const offBlocks = [
      createFilesBlock({
        label: "authored-class-or-this#class-keyword",
        files: ["packages/ab/src/old.ts", "src/old.ts"],
      }),
      createFilesBlock({ label: "loop-keyword#loop-statement", files: ["packages/a/src/loop.ts"] }),
    ];

    const expectedOffBlocks = [
      createFilesBlock({ label: "loop-keyword#loop-statement", files: ["src/loop.ts"] }),
    ];

    const sliceOffBlocks = createSliceOffBlocks({
      root: { placement: "package", directory: packagesA.value },
      offBlocks,
    });

    expect(sliceOffBlocks).toEqual(expectedOffBlocks);
  });
});

describe("nested configuration paths in a named repository", () => {
  it("uses the named settings file for both projection reach and folder attribution", () => {
    const libA = createRepoPath("pkg/lib/a.ts");
    assert(libA.outcome === "ok");
    const oldA = createRepoPath("old/a.ts");
    assert(oldA.outcome === "ok");
    const configs = everyOk({
      entries: ["hone.config.json", "pkg/hone.config.json", "pkg/lib/eslint.config.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(configs.outcome === "ok");
    const otherConfigs = everyOk({
      entries: ["idle/hone.config.json", "idle/eslint.config.mjs", "old/disciplines.json"] as const,
      resolve: createRepoPath,
    });
    assert(otherConfigs.outcome === "ok");
    const request = {
      settingsFile: "hone.config.json",
      trackedPaths: [...configs.value, libA.value, ...otherConfigs.value, oldA.value],
      files: [libA.value, oldA.value],
    } as const;

    const nested = createNestedConfigurationFolders(request);
    const unprojected = createUnprojectedFolders({ ...request, lookup: "nearest-to-file" });

    expect({ nested, unprojected }).toEqual({
      nested: ["pkg"],
      unprojected: [{ folder: "pkg/lib", selectionFolder: "pkg" }],
    });
  });
});

describe("createNestedConfigurationFolders", () => {
  const NESTED_TREE = tracked([
    "fixtures/consumer/disciplines.json",
    "fixtures/consumer/inner/disciplines.json",
    "fixtures/plain/disciplines.json",
    "fixtures/idle/disciplines.json",
    "fixtures/Zeta/disciplines.json",
  ]);

  it("names each outermost folder holding its own disciplines.json and a file under check", () => {
    const nestedConfigurationFolders = createNestedConfigurationFolders({
      settingsFile: "disciplines.json",
      trackedPaths: NESTED_TREE,
      files: tracked([
        "fixtures/consumer/inner/old.ts",
        "fixtures/plain/x.ts",
        "fixtures/Zeta/z.ts",
        "src/a.ts",
      ]),
    });

    expect(nestedConfigurationFolders).toEqual([
      "fixtures/Zeta",
      "fixtures/consumer",
      "fixtures/plain",
    ]);
  });
});

describe("createUnprojectedFolders", () => {
  const OWN_CONFIG_TREE = tracked([
    "eslint.config.mjs",
    "fixtures/Linted/disciplines.json",
    "fixtures/Linted/eslint.config.mjs",
    "fixtures/Linted/inner/eslint.config.mjs",
    "fixtures/rooted/disciplines.json",
    "fixtures/deep/disciplines.json",
    "fixtures/deep/tool/eslint.config.mjs",
    "fixtures/idle/disciplines.json",
    "fixtures/idle/eslint.config.mjs",
    "packages/a/eslint.config.mjs",
  ]);

  const FILES = tracked([
    "fixtures/Linted/inner/a.ts",
    "fixtures/rooted/src/parse.ts",
    "fixtures/deep/tool/b.ts",
    "fixtures/deep/c.ts",
    "packages/a/d.ts",
    "src/e.ts",
  ]);

  it("names each outermost folder inside a folder holding its own disciplines.json whose own ESLint config its files load, holding a file under check, beside the folder holding that disciplines.json", () => {
    const unprojectedFolders = createUnprojectedFolders({
      settingsFile: "disciplines.json",
      trackedPaths: OWN_CONFIG_TREE,
      files: FILES,
      lookup: "nearest-to-file",
    });

    expect(unprojectedFolders).toEqual([
      { folder: "fixtures/Linted", selectionFolder: "fixtures/Linted" },
      { folder: "fixtures/deep/tool", selectionFolder: "fixtures/deep" },
    ]);
  });

  it("names the outermost folder holding its own disciplines.json as the one a person would govern from this repository", () => {
    const unprojectedFolders = createUnprojectedFolders({
      settingsFile: "disciplines.json",
      trackedPaths: tracked([
        "eslint.config.mjs",
        "nested/disciplines.json",
        "nested/inner/disciplines.json",
        "nested/inner/src/eslint.config.mjs",
      ]),
      files: tracked(["nested/inner/src/n.ts"]),
      lookup: "nearest-to-file",
    });

    expect(unprojectedFolders).toEqual([{ folder: "nested/inner/src", selectionFolder: "nested" }]);
  });

  it("names no folder holding its own disciplines.json but no ESLint config, whose files load the config above it", () => {
    const unprojectedFolders = createUnprojectedFolders({
      settingsFile: "disciplines.json",
      trackedPaths: tracked(["eslint.config.mjs", "fixtures/rooted/disciplines.json"]),
      files: tracked(["fixtures/rooted/src/parse.ts"]),
      lookup: "nearest-to-file",
    });

    expect(unprojectedFolders).toEqual([]);
  });

  it("names no folder when every file loads the repository root's config", () => {
    const unprojectedFolders = createUnprojectedFolders({
      settingsFile: "disciplines.json",
      trackedPaths: OWN_CONFIG_TREE,
      files: FILES,
      lookup: "repository-root",
    });

    expect(unprojectedFolders).toEqual([]);
  });
});

describe("createOrphanedSliceDirectories", () => {
  it("names each tracked slice outside every config root and outside nested repositories", () => {
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");

    const orphanedSliceDirectories = createOrphanedSliceDirectories({
      settingsFile: "disciplines.json",
      projectionFile: projectionFile.value,
      trackedPaths: tracked([
        "disciplines.eslint.mjs",
        "packages/a/disciplines.eslint.mjs",
        "packages/old/disciplines.eslint.mjs",
        "packages/Zeta/disciplines.eslint.mjs",
        "fixtures/consumer/disciplines.json",
        "fixtures/consumer/disciplines.eslint.mjs",
      ]),
      roots: [REPOSITORY, { placement: "package", directory: packagesA.value }],
    });

    expect(orphanedSliceDirectories).toEqual(["packages/Zeta", "packages/old"]);
  });
});

describe("createOrphanedSliceDirectories with a named settings file", () => {
  it("leaves out a tracked slice inside a nested repository holding the settings file it is handed", () => {
    const projectionFile = createRepoPath("disciplines.eslint.mjs");
    assert(projectionFile.outcome === "ok");

    const orphanedSliceDirectories = createOrphanedSliceDirectories({
      settingsFile: "hone.config.json",
      projectionFile: projectionFile.value,
      trackedPaths: tracked([
        "packages/old/disciplines.eslint.mjs",
        "fixtures/consumer/hone.config.json",
        "fixtures/consumer/disciplines.eslint.mjs",
      ]),
      roots: [REPOSITORY],
    });

    expect(orphanedSliceDirectories).toEqual(["packages/old"]);
  });
});

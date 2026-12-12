import { assert, describe, expect, it } from "vitest";

import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import type { VersionOneWhyChain } from "../../../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import {
  type ConfigRoot,
  configRootsOf,
  governingPackageOf,
  orphanedSliceDirectoriesOf,
  packageFoldersOf,
  nestedConfigurationFoldersOf,
  sliceRecordsOf,
  mapRootToSlicePath,
  unprojectedFoldersOf,
} from "./projection-slices.ts";

const VERSION_ONE_CAUSAL_WHY_CHAIN: VersionOneWhyChain = {
  whys: [
    {
      why: "Why does the audit refuse tracker ids in carve-out names?",
      because:
        "The audit's name matcher accepts only lowercase slugs, and tracker ids carry uppercase letters.",
      evidence: "tools/audit/name-matcher.ts:14",
    },
    {
      why: "Why does the name matcher accept only lowercase slugs?",
      because:
        "It was copied from the branch-name validator, which lowercases because git refs fold case on Windows.",
      evidence: "tools/git/branch-name.ts:8",
    },
    {
      why: "Why was the matcher copied from the branch-name validator?",
      because:
        "No shared slug type existed when the audit landed, so each tool wrote its own pattern.",
      evidence: "PR #212, merged 2026-07-02",
    },
    {
      why: "Why did no shared slug type exist when the audit landed?",
      because:
        "The values package that now holds RepoPath was split out two months after the audit.",
      evidence: "packages/values/package.json:3",
    },
    {
      why: "Why was the values package split out after the audit?",
      because:
        "The split waited on the monorepo move, which left older tools on their own patterns.",
      evidence: "docs/decisions/0007-monorepo.md:21",
    },
  ],
  rootCause:
    "Older tools still carry patterns written before the monorepo move gave them shared value types.",
  rootCheck:
    "`git grep -n slugPattern tools/` today still returns tools/audit/name-matcher.ts:14 and no import from packages/values.",
  readback:
    "Older tools still carry pre-monorepo patterns, therefore the audit never adopted the shared slug type, therefore its matcher copied the branch-name validator's lowercase rule, therefore the audit refuses tracker ids in carve-out names.",
  owner: "capture 01a0b421",
};

const eslint = "eslint" as const;

const tracked = (paths: readonly string[]) => repoPathSchema.array().parse(paths);

const REPOSITORY: ConfigRoot = { placement: "repository" };
const PACKAGE_A = { placement: "package", directory: "packages/a" } as const;
const PACKAGE_B = { placement: "package", directory: "packages/b" } as const;
const NESTED_IN_A = { placement: "package", directory: "packages/a/tools" } as const;

const createCarveOut = (request: {
  readonly classSyntax: ClauseAddress;
  readonly file: string;
}): ExceptionRecord => ({
  kind: "file-carve-out",
  clause: request.classSyntax,
  mechanism: eslint,
  file: repoPathSchema.parse(request.file),
  reason: "Inherited class awaiting paydown",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
});

const createClauseWide = (request: { readonly classSyntax: ClauseAddress }): ExceptionRecord => ({
  kind: "clause-wide-carve-out",
  clause: request.classSyntax,
  mechanism: eslint,
  reason: "Class syntax carved out during migration",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
});

describe("configRootsOf", () => {
  it("is only the repository root when no package carries its own eslint.config", () => {
    const configRoots = configRootsOf({
      trackedPaths: tracked(["eslint.config.mjs", "src/a.ts", "package.json"]),
      declared: [],
      lookup: "nearest-to-file",
    });

    expect(configRoots).toEqual([REPOSITORY]);
  });

  it("adds each folder holding a tracked eslint.config file of any name ESLint looks up, in code-unit order", () => {
    const configRoots = configRootsOf({
      trackedPaths: tracked([
        "packages/b/eslint.config.ts",
        "packages/a/eslint.config.mjs",
        "packages/a/tools/eslint.config.cjs",
        "packages/c/eslint.config.json",
      ]),
      declared: [],
      lookup: "nearest-to-file",
    });

    expect(configRoots).toEqual([REPOSITORY, PACKAGE_A, NESTED_IN_A, PACKAGE_B]);
  });

  it("adds a declared folder whose eslint.config a wrapper generates and git does not track, once", () => {
    const configRoots = configRootsOf({
      trackedPaths: tracked(["packages/a/eslint.config.mjs", "packages/b/sku.config.ts"]),
      declared: tracked(["packages/b", "packages/a"]),
      lookup: "nearest-to-file",
    });

    expect(configRoots).toEqual([REPOSITORY, PACKAGE_A, PACKAGE_B]);
  });

  it("leaves out a folder inside another repository that has its own disciplines.json", () => {
    const configRoots = configRootsOf({
      trackedPaths: tracked([
        "fixtures/consumer/disciplines.json",
        "fixtures/consumer/eslint.config.mjs",
        "fixtures/consumer/packages/a/eslint.config.mjs",
        "packages/a/eslint.config.mjs",
      ]),
      declared: tracked(["fixtures/consumer/packages/b"]),
      lookup: "nearest-to-file",
    });

    expect(configRoots).toEqual([REPOSITORY, PACKAGE_A]);
  });

  it("counts only declared folders when ESLint resolves every file from the repository root's config", () => {
    const configRoots = configRootsOf({
      trackedPaths: tracked(["packages/a/eslint.config.mjs", "packages/b/sku.config.ts"]),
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
    const paths = everyOk({
      entries: ["packages/a", "team.eslint.mjs"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [packagesA, projectionFile] = paths.value;

    const slicePath = mapRootToSlicePath({
      root: { placement: "package", directory: packagesA },
      projectionFile,
    });

    expect(slicePath).toBe("packages/a/team.eslint.mjs");
  });
});

describe("sliceRecordsOf", () => {
  it("gives the repository root every record unchanged", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");

    const sliceRecords = sliceRecordsOf({
      root: REPOSITORY,
      records: [
        createCarveOut({ classSyntax: classSyntax.value, file: "packages/a/src/old.ts" }),
        createCarveOut({ classSyntax: classSyntax.value, file: "src/old.ts" }),
        createClauseWide({ classSyntax: classSyntax.value }),
      ],
    });

    expect(sliceRecords).toEqual([
      createCarveOut({ classSyntax: classSyntax.value, file: "packages/a/src/old.ts" }),
      createCarveOut({ classSyntax: classSyntax.value, file: "src/old.ts" }),
      createClauseWide({ classSyntax: classSyntax.value }),
    ]);
  });

  it("gives a package only the file records under it, with paths relative to the package, and every clause-wide record", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");

    const sliceRecords = sliceRecordsOf({
      root: { placement: "package", directory: packagesA.value },
      records: [
        createCarveOut({ classSyntax: classSyntax.value, file: "packages/a/src/old.ts" }),
        createCarveOut({ classSyntax: classSyntax.value, file: "packages/ab/src/old.ts" }),
        createCarveOut({ classSyntax: classSyntax.value, file: "src/old.ts" }),
        createCarveOut({ classSyntax: classSyntax.value, file: "packages/a/route/[id].ts" }),
        createClauseWide({ classSyntax: classSyntax.value }),
      ],
    });

    expect(sliceRecords).toEqual([
      createCarveOut({ classSyntax: classSyntax.value, file: "src/old.ts" }),
      createCarveOut({ classSyntax: classSyntax.value, file: "route/[id].ts" }),
      createClauseWide({ classSyntax: classSyntax.value }),
    ]);
  });

  it("keeps a record under a nested package in the enclosing package's slice too", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");

    const sliceRecords = sliceRecordsOf({
      root: { placement: "package", directory: packagesA.value },
      records: [
        createCarveOut({ classSyntax: classSyntax.value, file: "packages/a/tools/old.ts" }),
      ],
    });

    expect(sliceRecords).toEqual([
      createCarveOut({ classSyntax: classSyntax.value, file: "tools/old.ts" }),
    ]);
  });
});

describe("packageFoldersOf", () => {
  it("is the folder of every package root, leaving out the repository root", () => {
    const paths = everyOk({
      entries: ["packages/a", "packages/a/tools"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [packagesA, aTools] = paths.value;

    const packageFolders = packageFoldersOf({
      roots: [
        REPOSITORY,
        { placement: "package", directory: packagesA },
        { placement: "package", directory: aTools },
      ],
    });

    expect([...packageFolders]).toEqual(["packages/a", "packages/a/tools"]);
  });
});

describe("governingPackageOf", () => {
  const packages = new Set(["packages/a", "packages/a/tools", "packages/b"]);

  it("is the deepest package folder holding the file", () => {
    const toolsRun = createRepoPath("packages/a/tools/run.ts");
    assert(toolsRun.outcome === "ok");

    const governingPackage = governingPackageOf({ file: toolsRun.value, packages });

    expect(governingPackage).toBe("packages/a/tools");
  });

  it("is the package folder for a file directly under it", () => {
    const aX = createRepoPath("packages/a/x.ts");
    assert(aX.outcome === "ok");

    const governingPackage = governingPackageOf({ file: aX.value, packages });

    expect(governingPackage).toBe("packages/a");
  });

  it("is no package for a file outside every package, even one whose folder starts like a package", () => {
    const abX = createRepoPath("packages/ab/x.ts");
    assert(abX.outcome === "ok");

    const governingPackage = governingPackageOf({ file: abX.value, packages });

    expect(governingPackage).toBeUndefined();
  });

  it("is no package for a file at the repository root", () => {
    const xPath = createRepoPath("x.ts");
    assert(xPath.outcome === "ok");

    const governingPackage = governingPackageOf({ file: xPath.value, packages });

    expect(governingPackage).toBeUndefined();
  });
});

describe("nested configuration paths in a named repository", () => {
  it("uses the named settings file for both projection reach and folder attribution", () => {
    const paths = everyOk({
      entries: [
        "hone.config.json",
        "pkg/hone.config.json",
        "pkg/lib/eslint.config.mjs",
        "pkg/lib/a.ts",
        "idle/hone.config.json",
        "idle/eslint.config.mjs",
        "old/disciplines.json",
        "old/a.ts",
      ] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [, , , libA, , , , oldA] = paths.value;
    const request = {
      settingsFile: "hone.config.json",
      trackedPaths: paths.value,
      files: [libA, oldA],
    };

    const nested = nestedConfigurationFoldersOf(request);
    const unprojected = unprojectedFoldersOf({ ...request, lookup: "nearest-to-file" });

    expect({ nested, unprojected }).toEqual({
      nested: ["pkg"],
      unprojected: [{ folder: "pkg/lib", selectionFolder: "pkg" }],
    });
  });
});

describe("nestedConfigurationFoldersOf", () => {
  const NESTED_TREE = tracked([
    "fixtures/consumer/disciplines.json",
    "fixtures/consumer/inner/disciplines.json",
    "fixtures/plain/disciplines.json",
    "fixtures/idle/disciplines.json",
  ]);

  it("names each outermost folder holding its own disciplines.json and a file under check", () => {
    const nestedConfigurationFolders = nestedConfigurationFoldersOf({
      settingsFile: "disciplines.json",
      trackedPaths: NESTED_TREE,
      files: tracked(["fixtures/consumer/inner/old.ts", "fixtures/plain/x.ts", "src/a.ts"]),
    });

    expect(nestedConfigurationFolders).toEqual(["fixtures/consumer", "fixtures/plain"]);
  });
});

describe("unprojectedFoldersOf", () => {
  const OWN_CONFIG_TREE = tracked([
    "eslint.config.mjs",
    "fixtures/linted/disciplines.json",
    "fixtures/linted/eslint.config.mjs",
    "fixtures/linted/inner/eslint.config.mjs",
    "fixtures/rooted/disciplines.json",
    "fixtures/deep/disciplines.json",
    "fixtures/deep/tool/eslint.config.mjs",
    "fixtures/idle/disciplines.json",
    "fixtures/idle/eslint.config.mjs",
    "packages/a/eslint.config.mjs",
  ]);

  const FILES = tracked([
    "fixtures/linted/inner/a.ts",
    "fixtures/rooted/src/parse.ts",
    "fixtures/deep/tool/b.ts",
    "fixtures/deep/c.ts",
    "packages/a/d.ts",
    "src/e.ts",
  ]);

  it("names each outermost folder inside a folder holding its own disciplines.json whose own ESLint config its files load, holding a file under check, beside the folder holding that disciplines.json", () => {
    const unprojectedFolders = unprojectedFoldersOf({
      settingsFile: "disciplines.json",
      trackedPaths: OWN_CONFIG_TREE,
      files: FILES,
      lookup: "nearest-to-file",
    });

    expect(unprojectedFolders).toEqual([
      { folder: "fixtures/deep/tool", selectionFolder: "fixtures/deep" },
      { folder: "fixtures/linted", selectionFolder: "fixtures/linted" },
    ]);
  });

  it("names the outermost folder holding its own disciplines.json as the one a person would govern from this repository", () => {
    const unprojectedFolders = unprojectedFoldersOf({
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
    const unprojectedFolders = unprojectedFoldersOf({
      settingsFile: "disciplines.json",
      trackedPaths: tracked(["eslint.config.mjs", "fixtures/rooted/disciplines.json"]),
      files: tracked(["fixtures/rooted/src/parse.ts"]),
      lookup: "nearest-to-file",
    });

    expect(unprojectedFolders).toEqual([]);
  });

  it("names no folder when every file loads the repository root's config", () => {
    const unprojectedFolders = unprojectedFoldersOf({
      settingsFile: "disciplines.json",
      trackedPaths: OWN_CONFIG_TREE,
      files: FILES,
      lookup: "repository-root",
    });

    expect(unprojectedFolders).toEqual([]);
  });
});

describe("orphanedSliceDirectoriesOf", () => {
  it("names each tracked slice outside every config root and outside nested repositories", () => {
    const packagesA = createRepoPath("packages/a");
    assert(packagesA.outcome === "ok");

    const orphanedSliceDirectories = orphanedSliceDirectoriesOf({
      trackedPaths: tracked([
        "disciplines.eslint.mjs",
        "packages/a/disciplines.eslint.mjs",
        "packages/old/disciplines.eslint.mjs",
        "fixtures/consumer/disciplines.json",
        "fixtures/consumer/disciplines.eslint.mjs",
      ]),
      roots: [REPOSITORY, { placement: "package", directory: packagesA.value }],
    });

    expect(orphanedSliceDirectories).toEqual(["packages/old"]);
  });
});

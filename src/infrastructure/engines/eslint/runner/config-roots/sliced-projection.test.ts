import { assert, describe, expect, it, vi } from "vitest";

import type { OffBlock } from "../../../../../application/ports/engine/projection-steps.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { areAbsolutePaths } from "../../../../../domain/repository/absolute-paths.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { type ProjectedPiece, createProjectionText } from "../projection/projection-text.ts";
import type { CurrentProjection, ProjectionFiles } from "../projection/projection.ts";
import type { ConfigRoot } from "./projection-slices.ts";
import {
  createNamespaceImports,
  createNamespacePluginSpecifier,
  type ProjectionRule,
  type ProjectionSource,
  type SliceOrigin,
  slicedProjectionWrites,
  sliceTextOf,
} from "./sliced-projection.ts";

const WINDOWS_INSTALL_ROOT = "C:\\repo\\node_modules\\@hailstails\\hone";

const WINDOWS_REPO_ROOT = "C:\\repo";

const INSTALL_ROOT = "/repo/node_modules/@hailstails/hone";

const REPO_ROOT = "/repo";

const CLASS_MODULE: Extract<ProjectionSource, { readonly kind: "module" }> = {
  kind: "module",
  pieceRoot: "/repo/infrastructure/engines/eslint/authored-class-or-this/class-keyword",
  pluginModule: "class-authoring.ts",
};

const CLASS_RULE = {
  ruleId: "hone/no-class-authoring",
  options: [],
  pluginNamespace: "hone",
  rule: "no-class-authoring",
  source: CLASS_MODULE,
} satisfies ProjectionRule;

const ORIGIN = {
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
  install: { form: "source" },
} satisfies Omit<SliceOrigin, "repoRoot" | "installRoot">;

const WINDOWS_ORIGIN = {
  path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
  install: { form: "source" },
} satisfies Omit<SliceOrigin, "repoRoot" | "installRoot">;

const REPOSITORY: ConfigRoot = { placement: "repository" };
const createClassSyntaxOffBlock = (request: { readonly files: readonly RepoPath[] }): OffBlock => ({
  category: "file-records",
  label: "authored-class-or-this#class-keyword",
  ruleIds: ["hone/no-class-authoring"],
  scope: { kind: "files", files: request.files },
});

const createPackagePiece = (): ProjectedPiece => ({
  pluginNamespace: "hone",
  pluginImports: [
    "../../infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
  ],
  pluginRules: [{ rule: "no-class-authoring", source: 0 }],
  rules: [{ ruleId: "hone/no-class-authoring", options: [] }],
});

const createEmptyPackageSlice = () =>
  createProjectionText({
    namespacePluginSpecifier: "../../node_modules/@hailstails/hone/src/namespace-plugin.ts",
    selectedPieces: [createPackagePiece()],
    offBlocks: [],
  });

const createPresentProjection = (text: string): CurrentProjection => ({
  presence: "present",
  text,
});

const DEFAULT_PROJECTION_FILE = "disciplines.eslint.mjs";

const REPOSITORY_PROJECTION = "team.eslint.mjs";

const PACKAGE_A_SLICE_FILE = "packages/a/team.eslint.mjs";

const OLD_SLICE_FILE = "packages/old/disciplines.eslint.mjs";

const PACKAGE_A_FOLDER = "packages/a";

const LEGACY_IN_PACKAGE_A = "packages/a/src/legacy.ts";

const ADAPTER = "src/adapter.ts";

const LEGACY_FROM_PACKAGE_A = "src/legacy.ts";

const createPackageASlice = (request: { readonly legacyFromPackageA: RepoPath }) =>
  createProjectionText({
    namespacePluginSpecifier: "../../node_modules/@hailstails/hone/src/namespace-plugin.ts",
    selectedPieces: [createPackagePiece()],
    offBlocks: [createClassSyntaxOffBlock({ files: [request.legacyFromPackageA] })],
  });

const writeAsAsked: ProjectionFiles["writeAt"] = ({ file }) => ({
  outcome: "ok",
  value: { path: file, effect: "written" },
});

const createProjectionFiles = (request: { readonly secondSlice: CurrentProjection }) => ({
  readAt: vi
    .fn<ProjectionFiles["readAt"]>()
    .mockReturnValue({ outcome: "ok", value: { presence: "absent" } })
    .mockReturnValueOnce({ outcome: "ok", value: { presence: "absent" } })
    .mockReturnValueOnce({ outcome: "ok", value: request.secondSlice }),
  writeAt: writeAsAsked,
  removeAt: vi
    .fn<ProjectionFiles["removeAt"]>()
    .mockReturnValue({ outcome: "ok", value: undefined }),
});

describe("sliceTextOf", () => {
  it("imports the plugin relative to the package folder and keeps only that package's off block files, re-pathed to it", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const packageFolder = createRepoPath(PACKAGE_A_FOLDER);
    assert(packageFolder.outcome === "ok");
    const legacyInPackageA = createRepoPath(LEGACY_IN_PACKAGE_A);
    assert(legacyInPackageA.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const legacyFromPackageA = createRepoPath(LEGACY_FROM_PACKAGE_A);
    assert(legacyFromPackageA.outcome === "ok");
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder.value };
    const classSyntaxOffBlock = createClassSyntaxOffBlock({
      files: [legacyInPackageA.value, adapter.value],
    });
    const packageASlice = createPackageASlice({ legacyFromPackageA: legacyFromPackageA.value });

    const sliceText = sliceTextOf({
      projectionFile: projectionFile.value,
      rules: [CLASS_RULE],
      offBlocks: [classSyntaxOffBlock],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      root: packageA,
    });

    expect(sliceText).toEqual({ outcome: "ok", value: packageASlice });
  });

  it("imports each module a namespace draws on once, in the order its rules name them, with the namespace plugin from the install", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const loopsRule: ProjectionRule = {
      ...CLASS_RULE,
      ruleId: "hone/no-for-of",
      rule: "no-for-of",
      source: {
        kind: "module",
        pieceRoot: "/repo/infrastructure/engines/eslint/loop-keyword/loop-statement",
        pluginModule: "loops.ts",
      },
    };
    const thisRule: ProjectionRule = {
      ...CLASS_RULE,
      ruleId: "hone/no-this",
      rule: "no-this",
    };

    const slice = sliceTextOf({
      projectionFile: projectionFile.value,
      rules: [CLASS_RULE, loopsRule, thisRule],
      offBlocks: [],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      root: REPOSITORY,
    });

    expect(slice).toEqual({
      outcome: "ok",
      value: `import piece0_create from "./node_modules/@hailstails/hone/src/namespace-plugin.ts";
import piece0_0 from "./infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";
import piece0_1 from "./infrastructure/engines/eslint/loop-keyword/loop-statement/loops.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0_create({ namespace: "hone", plugins: [piece0_0, piece0_1], selected: {"no-class-authoring":0,"no-for-of":1,"no-this":0} }) },
    rules: { "hone/no-class-authoring": "error", "hone/no-for-of": "error", "hone/no-this": "error" },
  },
];
`,
    });
  });

  it("gives the repository root every off block file with root-relative paths and a root-relative import", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const legacyInPackageA = createRepoPath(LEGACY_IN_PACKAGE_A);
    assert(legacyInPackageA.outcome === "ok");
    const adapter = createRepoPath(ADAPTER);
    assert(adapter.outcome === "ok");
    const classSyntaxOffBlock = createClassSyntaxOffBlock({
      files: [legacyInPackageA.value, adapter.value],
    });

    const sliceText = sliceTextOf({
      projectionFile: projectionFile.value,
      rules: [CLASS_RULE],
      offBlocks: [classSyntaxOffBlock],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      root: REPOSITORY,
    });

    expect(sliceText).toEqual({
      outcome: "ok",
      value: createProjectionText({
        namespacePluginSpecifier: "./node_modules/@hailstails/hone/src/namespace-plugin.ts",
        selectedPieces: [
          {
            ...createPackagePiece(),
            pluginImports: [
              "./infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
            ],
          },
        ],
        offBlocks: [classSyntaxOffBlock],
      }),
    });
  });

  it("is piece-invalid when the piece is on another drive from the package it would be imported into", () => {
    const windowsRepoRoot = createAbsoluteRoot(WINDOWS_REPO_ROOT);
    assert(windowsRepoRoot.outcome === "ok");
    const windowsInstallRoot = createAbsoluteRoot(WINDOWS_INSTALL_ROOT);
    assert(windowsInstallRoot.outcome === "ok");
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const packageFolderPath = createRepoPath(PACKAGE_A_FOLDER);
    assert(packageFolderPath.outcome === "ok");
    const packageFolder = packageFolderPath.value;
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder };

    const sliceText = sliceTextOf({
      projectionFile: projectionFile.value,
      rules: [
        {
          ...CLASS_RULE,
          source: { ...CLASS_MODULE, pieceRoot: "D:\\pieces\\class-keyword" },
        },
      ],
      offBlocks: [],
      origin: {
        ...WINDOWS_ORIGIN,
        repoRoot: windowsRepoRoot.value,
        installRoot: windowsInstallRoot.value,
      },
      root: packageA,
    });

    expect(sliceText).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "D:\\pieces\\class-keyword",
        detail: {
          kind: "on-another-root",
        },
      },
    });
  });
});

describe("createNamespacePluginSpecifier", () => {
  it("is tool-failed, naming the importing folder, when Hone is installed on another drive", () => {
    const roots = {
      repoRoot: WINDOWS_REPO_ROOT,
      importingDirectory: "C:\\repo\\packages\\web",
      installRoot: "D:\\hone",
    };
    assert(areAbsolutePaths(roots));
    const { repoRoot, importingDirectory, installRoot } = roots;

    const specifier = createNamespacePluginSpecifier({
      importingDirectory,
      origin: { ...WINDOWS_ORIGIN, repoRoot, installRoot },
    });

    expect(specifier).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "namespace-plugin-unimportable",
          importingDirectory: "C:\\repo\\packages\\web",
        },
      },
    });
  });
});

describe("createNamespaceImports", () => {
  it("is tool-failed, naming the reused rules and the importing folder, when Hone is installed on another drive", () => {
    const roots = {
      repoRoot: WINDOWS_REPO_ROOT,
      importingDirectory: "C:\\repo\\packages\\web",
      installRoot: "D:\\hone",
    };
    assert(areAbsolutePaths(roots));
    const { repoRoot, importingDirectory, installRoot } = roots;

    const namespaces = createNamespaceImports({
      rules: [{ ...CLASS_RULE, source: { kind: "reused", reuses: "typescript-eslint" } }],
      importingDirectory,
      origin: { ...WINDOWS_ORIGIN, repoRoot, installRoot },
    });

    expect(namespaces).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "reused-rules-unimportable",
          reuses: "typescript-eslint",
          importingDirectory: "C:\\repo\\packages\\web",
        },
      },
    });
  });

  it("groups each namespace's sources and imports each from the given folder, a reused source by its package entry", () => {
    const packageFolder = createAbsoluteRoot("/repo/packages/a");
    assert(packageFolder.outcome === "ok");
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const explicitAny: ProjectionRule = {
      ...CLASS_RULE,
      ruleId: "hone-untyped-value/no-explicit-any",
      pluginNamespace: "hone-untyped-value",
      rule: "no-explicit-any",
      source: { kind: "reused", reuses: "typescript-eslint" },
    };
    const implicitAnyLet: ProjectionRule = {
      ...explicitAny,
      ruleId: "hone-untyped-value/implicit-any-let",
      rule: "implicit-any-let",
      source: {
        kind: "module",
        pieceRoot: "/install/src/infrastructure/engines/protocol/plugin-rules",
        pluginModule: "implicit-any-let.js",
      },
    };

    const namespaces = createNamespaceImports({
      rules: [CLASS_RULE, explicitAny, implicitAnyLet],
      importingDirectory: packageFolder.value,
      origin: {
        ...ORIGIN,
        repoRoot: repoRoot.value,
        installRoot: installRoot.value,
        install: { form: "package", root: "/install", name: "@hailstails/hone" },
      },
    });

    expect(namespaces).toEqual({
      outcome: "ok",
      value: [
        {
          namespace: "hone",
          sources: [
            "../../infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts",
          ],
          rules: [{ rule: "no-class-authoring", source: 0 }],
        },
        {
          namespace: "hone-untyped-value",
          sources: [
            "@hailstails/hone/src/infrastructure/engines/protocol/plugin-rules/implicit-any-let.js",
            "@hailstails/hone/reused-rules/typescript-eslint",
          ],
          rules: [
            { rule: "implicit-any-let", source: 0 },
            { rule: "no-explicit-any", source: 1 },
          ],
        },
      ],
    });
  });
});

describe("slicedProjectionWrites over the config roots", () => {
  it("reads the state of every config root's slice and of every tracked slice outside them", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const oldSliceFile = createRepoPath("packages/old/team.eslint.mjs");
    assert(oldSliceFile.outcome === "ok");
    const packageFolder = createRepoPath(PACKAGE_A_FOLDER);
    assert(packageFolder.outcome === "ok");
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder.value };
    const projectionFiles = createProjectionFiles({ secondSlice: { presence: "absent" } });

    slicedProjectionWrites({
      settingsFile: "disciplines.json",
      projectionFile: projectionFile.value,
      rules: [CLASS_RULE],
      offBlocks: [],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      projectionFiles,
      roots: [REPOSITORY, packageA],
      trackedPaths: [oldSliceFile.value],
    });

    expect(projectionFiles.readAt.mock.calls).toEqual([
      [{ file: REPOSITORY_PROJECTION }],
      [{ file: PACKAGE_A_SLICE_FILE }],
      [{ file: "packages/old/team.eslint.mjs" }],
    ]);
  });

  it("writes one slice per config root, the repository root first, each at its own folder", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const repositoryProjection = createRepoPath(REPOSITORY_PROJECTION);
    assert(repositoryProjection.outcome === "ok");
    const packageASliceFile = createRepoPath(PACKAGE_A_SLICE_FILE);
    assert(packageASliceFile.outcome === "ok");
    const packageFolder = createRepoPath(PACKAGE_A_FOLDER);
    assert(packageFolder.outcome === "ok");
    const legacyInPackage = createRepoPath(LEGACY_IN_PACKAGE_A);
    assert(legacyInPackage.outcome === "ok");
    const legacyFromPackage = createRepoPath(LEGACY_FROM_PACKAGE_A);
    assert(legacyFromPackage.outcome === "ok");
    const packageASlice = createPackageASlice({ legacyFromPackageA: legacyFromPackage.value });
    const projectionFiles = {
      ...createProjectionFiles({ secondSlice: { presence: "absent" } }),
      writeAt: vi
        .fn<ProjectionFiles["writeAt"]>()
        .mockReturnValueOnce(writeAsAsked({ file: repositoryProjection.value, text: "" }))
        .mockReturnValueOnce(writeAsAsked({ file: packageASliceFile.value, text: "" })),
    };

    const writes = slicedProjectionWrites({
      settingsFile: "disciplines.json",
      projectionFile: repositoryProjection.value,
      rules: [CLASS_RULE],
      offBlocks: [createClassSyntaxOffBlock({ files: [legacyInPackage.value] })],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      projectionFiles,
      roots: [REPOSITORY, { placement: "package", directory: packageFolder.value }],
      trackedPaths: [],
    });

    expect({ writes, written: projectionFiles.writeAt.mock.calls }).toEqual({
      writes: {
        outcome: "ok",
        value: [
          { path: "team.eslint.mjs", effect: "written" },
          { path: "packages/a/team.eslint.mjs", effect: "written" },
        ],
      },
      written: [
        [{ file: "team.eslint.mjs", text: expect.any(String) }],
        [{ file: "packages/a/team.eslint.mjs", text: packageASlice }],
      ],
    });
  });
});

describe("slicedProjectionWrites over tracked slices outside every config root", () => {
  it("removes a tracked slice whose folder is no longer a config root when its bytes are exactly what Hone would write there", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath(DEFAULT_PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const oldSliceFilePath = createRepoPath(OLD_SLICE_FILE);
    assert(oldSliceFilePath.outcome === "ok");
    const oldSliceFile = oldSliceFilePath.value;
    const projectionFiles = createProjectionFiles({
      secondSlice: createPresentProjection(createEmptyPackageSlice()),
    });

    const writes = slicedProjectionWrites({
      settingsFile: "disciplines.json",
      projectionFile: projectionFile.value,
      rules: [CLASS_RULE],
      offBlocks: [],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      projectionFiles,
      roots: [REPOSITORY],
      trackedPaths: [oldSliceFile],
    });

    expect({ writes, removed: projectionFiles.removeAt.mock.calls }).toEqual({
      writes: {
        outcome: "ok",
        value: [
          { path: "disciplines.eslint.mjs", effect: "written" },
          { path: "packages/old/disciplines.eslint.mjs", effect: "removed" },
        ],
      },
      removed: [[{ file: "packages/old/disciplines.eslint.mjs" }]],
    });
  });

  it("leaves a tracked slice outside every config root in place when its bytes are not what Hone would write", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath(DEFAULT_PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const oldSliceFilePath = createRepoPath(OLD_SLICE_FILE);
    assert(oldSliceFilePath.outcome === "ok");
    const oldSliceFile = oldSliceFilePath.value;
    const projectionFiles = createProjectionFiles({
      secondSlice: createPresentProjection("export default [];\n"),
    });

    const writes = slicedProjectionWrites({
      settingsFile: "disciplines.json",
      projectionFile: projectionFile.value,
      rules: [CLASS_RULE],
      offBlocks: [],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      projectionFiles,
      roots: [REPOSITORY],
      trackedPaths: [oldSliceFile],
    });

    expect({ writes, removed: projectionFiles.removeAt.mock.calls }).toEqual({
      writes: {
        outcome: "ok",
        value: [
          { path: "disciplines.eslint.mjs", effect: "written" },
          { path: "packages/old/disciplines.eslint.mjs", effect: "left-in-place" },
        ],
      },
      removed: [],
    });
  });
});

describe("slicedProjectionWrites when a tracked slice outside every config root cannot be read", () => {
  it("fails naming the slice and removes nothing", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath(DEFAULT_PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const oldSliceFile = createRepoPath(OLD_SLICE_FILE);
    assert(oldSliceFile.outcome === "ok");
    const projectionFiles = {
      ...createProjectionFiles({ secondSlice: { presence: "absent" } }),
      readAt: vi
        .fn<ProjectionFiles["readAt"]>()
        .mockReturnValueOnce({ outcome: "ok", value: { presence: "absent" } })
        .mockReturnValueOnce({
          outcome: "failed",
          error: { kind: "file-unreadable", file: oldSliceFile.value, detail: "EACCES" },
        }),
    };

    const writes = slicedProjectionWrites({
      settingsFile: "disciplines.json",
      projectionFile: projectionFile.value,
      rules: [CLASS_RULE],
      offBlocks: [],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      projectionFiles,
      roots: [REPOSITORY],
      trackedPaths: [oldSliceFile.value],
    });

    expect({ writes, removed: projectionFiles.removeAt.mock.calls }).toEqual({
      writes: {
        outcome: "failed",
        error: { kind: "file-unreadable", file: OLD_SLICE_FILE, detail: "EACCES" },
      },
      removed: [],
    });
  });
});

describe("slicedProjectionWrites when a config root's slice cannot be read", () => {
  it("fails naming the slice and writes nothing", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const packageFolder = createRepoPath(PACKAGE_A_FOLDER);
    assert(packageFolder.outcome === "ok");
    const packageASliceFile = createRepoPath(PACKAGE_A_SLICE_FILE);
    assert(packageASliceFile.outcome === "ok");
    const projectionFiles = {
      ...createProjectionFiles({ secondSlice: { presence: "absent" } }),
      readAt: vi
        .fn<ProjectionFiles["readAt"]>()
        .mockReturnValueOnce({ outcome: "ok", value: { presence: "absent" } })
        .mockReturnValueOnce({
          outcome: "failed",
          error: { kind: "file-unreadable", file: packageASliceFile.value, detail: "EACCES" },
        }),
      writeAt: vi.fn<ProjectionFiles["writeAt"]>(),
    };

    const writes = slicedProjectionWrites({
      settingsFile: "disciplines.json",
      projectionFile: projectionFile.value,
      rules: [CLASS_RULE],
      offBlocks: [],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      projectionFiles,
      roots: [REPOSITORY, { placement: "package", directory: packageFolder.value }],
      trackedPaths: [],
    });

    expect({ writes, written: projectionFiles.writeAt.mock.calls }).toEqual({
      writes: {
        outcome: "failed",
        error: { kind: "file-unreadable", file: PACKAGE_A_SLICE_FILE, detail: "EACCES" },
      },
      written: [],
    });
  });
});

describe("slicedProjectionWrites when a stale slice cannot be removed", () => {
  it("fails as the projection files fail when a stale slice cannot be removed", () => {
    const repoRoot = createAbsoluteRoot(REPO_ROOT);
    assert(repoRoot.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const projectionFile = createRepoPath(DEFAULT_PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const oldSliceFilePath = createRepoPath(OLD_SLICE_FILE);
    assert(oldSliceFilePath.outcome === "ok");
    const oldSliceFile = oldSliceFilePath.value;
    const projectionFiles = {
      ...createProjectionFiles({ secondSlice: createPresentProjection(createEmptyPackageSlice()) }),
      removeAt: vi.fn<ProjectionFiles["removeAt"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "tool-failed", detail: { kind: "unconverted", text: "EPERM" } },
      }),
    };

    const writes = slicedProjectionWrites({
      settingsFile: "disciplines.json",
      projectionFile: projectionFile.value,
      rules: [CLASS_RULE],
      offBlocks: [],
      origin: { ...ORIGIN, repoRoot: repoRoot.value, installRoot: installRoot.value },
      projectionFiles,
      roots: [REPOSITORY],
      trackedPaths: [oldSliceFile],
    });

    expect(writes).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "unconverted", text: "EPERM" } },
    });
  });
});

describe("slicedProjectionWrites on Windows paths", () => {
  it("writes a package slice at its repository path, importing the piece by a forward-slash path from the package folder", () => {
    const windowsRepoRoot = createAbsoluteRoot(WINDOWS_REPO_ROOT);
    assert(windowsRepoRoot.outcome === "ok");
    const windowsInstallRoot = createAbsoluteRoot(WINDOWS_INSTALL_ROOT);
    assert(windowsInstallRoot.outcome === "ok");
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const packageASliceFile = createRepoPath(PACKAGE_A_SLICE_FILE);
    assert(packageASliceFile.outcome === "ok");
    const packageFolder = createRepoPath(PACKAGE_A_FOLDER);
    assert(packageFolder.outcome === "ok");
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder.value };
    const projectionFiles = {
      ...createProjectionFiles({ secondSlice: { presence: "absent" } }),
      writeAt: vi.fn<ProjectionFiles["writeAt"]>().mockReturnValue({
        outcome: "ok",
        value: { path: packageASliceFile.value, effect: "written" },
      }),
    };

    const writes = slicedProjectionWrites({
      settingsFile: "disciplines.json",
      projectionFile: projectionFile.value,
      rules: [
        {
          ...CLASS_RULE,
          source: {
            ...CLASS_MODULE,
            pieceRoot:
              "C:\\repo\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
          },
        },
      ],
      offBlocks: [],
      origin: {
        ...WINDOWS_ORIGIN,
        repoRoot: windowsRepoRoot.value,
        installRoot: windowsInstallRoot.value,
      },
      projectionFiles,
      roots: [packageA],
      trackedPaths: [],
    });

    expect({ writes, written: projectionFiles.writeAt.mock.calls }).toEqual({
      writes: {
        outcome: "ok",
        value: [{ path: "packages/a/team.eslint.mjs", effect: "written" }],
      },
      written: [
        [
          {
            file: "packages/a/team.eslint.mjs",
            text: createEmptyPackageSlice(),
          },
        ],
      ],
    });
  });
});

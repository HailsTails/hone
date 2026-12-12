import { assert, describe, expect, it, vi } from "vitest";

import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import type { VersionOneWhyChain } from "../../../../../domain/records/discipline-exceptions/version-one-why-chain.ts";
import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../../../domain/rule-set/create-clause-address.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import type { ProjectionStates } from "../projection/projection-states.ts";
import { type ProjectedPiece, projectionText } from "../projection/projection-text.ts";
import type { CurrentProjection, ProjectionFiles } from "../projection/projection.ts";
import type { ConfigRoot } from "./projection-slices.ts";
import {
  createNamespaceImports,
  listPackageSliceProblems,
  type ProjectionClause,
  type ProjectionSource,
  type SliceOrigin,
  slicedProjectionWrites,
  sliceTextOf,
} from "./sliced-projection.ts";

const WINDOWS_INSTALL_ROOT = "C:\\repo\\node_modules\\@hailstails\\hone";

const WINDOWS_REPO_ROOT = "C:\\repo";

const INSTALL_ROOT = "/repo/node_modules/@hailstails/hone";

const REPO_ROOT = "/repo";

const ROOTS = [REPO_ROOT, INSTALL_ROOT] as const;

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

const CLASS_MODULE: Extract<ProjectionSource, { readonly kind: "module" }> = {
  kind: "module",
  pieceRoot: "/repo/mechanisms/eslint/CD-14",
  pluginModule: "cd14.eslint-plugin.ts",
};

const CLASS_CLAUSE = {
  ruleId: "hone/no-class-authoring",
  options: [],
  pluginNamespace: "hone",
  rule: "no-class-authoring",
  source: CLASS_MODULE,
} satisfies Omit<ProjectionClause, "address">;

const ORIGIN = {
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
  install: { form: "source" },
} satisfies Omit<SliceOrigin, "repoRoot" | "installRoot">;

const WINDOWS_ORIGIN = {
  path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
  install: { form: "source" },
} satisfies Omit<SliceOrigin, "repoRoot" | "installRoot">;

const REPOSITORY: ConfigRoot = { placement: "repository" };
const CARVE_OUT_IN_LEGACY = {
  kind: "file-carve-out",
  mechanism: eslint,
  reason: "Inherited class awaiting paydown",
  whyChain: VERSION_ONE_CAUSAL_WHY_CHAIN,
} satisfies Omit<Extract<ExceptionRecord, { kind: "file-carve-out" }>, "clause" | "file">;

const AUTHORISED_IN_ROOT_SOURCE = {
  kind: "authorised-location",
  provenance: {
    kind: "existing-authorisation",
    source:
      "fictional unit fixture mechanisms/eslint/runner/sliced-projection.test.ts; not historical authorisation",
  },
  mechanism: eslint,
  reason: "Structural location for the vendor adapter",
} satisfies Omit<Extract<ExceptionRecord, { kind: "authorised-location" }>, "clause" | "file">;

const createPackagePiece = (request: { readonly classSyntax: ClauseAddress }): ProjectedPiece => ({
  pluginNamespace: "hone",
  pluginImports: ["../../mechanisms/eslint/CD-14/cd14.eslint-plugin.ts"],
  pluginRules: [{ rule: "no-class-authoring", source: 0 }],
  clauses: [{ address: request.classSyntax, ruleId: "hone/no-class-authoring", options: [] }],
});

const createEmptyPackageSlice = (request: { readonly classSyntax: ClauseAddress }) =>
  projectionText({
    namespacePluginSpecifier: "../../node_modules/@hailstails/hone/src/namespace-plugin.ts",
    selectedPieces: [createPackagePiece({ classSyntax: request.classSyntax })],
    records: [],
  });

const ABSENT: CurrentProjection = { presence: "absent" };

const createPresentProjection = (text: string): CurrentProjection => ({
  presence: "present",
  text,
});

const DEFAULT_PROJECTION_FILE = "disciplines.eslint.mjs";

const REPOSITORY_PROJECTION = "team.eslint.mjs";

const PACKAGE_A_SLICE_FILE = "packages/a/team.eslint.mjs";

const OLD_PACKAGE_SLICE_FILE = "packages/old/team.eslint.mjs";

const OLD_SLICE_FILE = "packages/old/disciplines.eslint.mjs";

const PACKAGE_A_FOLDER = "packages/a";

const LEGACY_IN_PACKAGE_A = "packages/a/src/legacy.ts";

const ADAPTER = "src/adapter.ts";

const LEGACY_FROM_PACKAGE_A = "src/legacy.ts";

const createPackageASlice = (request: {
  readonly classSyntax: ClauseAddress;
  readonly legacyFromPackageA: RepoPath;
}) =>
  projectionText({
    namespacePluginSpecifier: "../../node_modules/@hailstails/hone/src/namespace-plugin.ts",
    selectedPieces: [createPackagePiece({ classSyntax: request.classSyntax })],
    records: [
      { ...CARVE_OUT_IN_LEGACY, clause: request.classSyntax, file: request.legacyFromPackageA },
    ],
  });

const writeAsAsked: ProjectionFiles["writeAt"] = ({ file }) => ({
  outcome: "ok",
  value: { path: file, effect: "written" },
});

const createProjectionFiles = (request: { readonly states: ProjectionStates }) => ({
  currentOf: vi
    .fn<ProjectionFiles["currentOf"]>()
    .mockReturnValue({ outcome: "ok", value: request.states }),
  writeAt: writeAsAsked,
  removeAt: vi
    .fn<ProjectionFiles["removeAt"]>()
    .mockReturnValue({ outcome: "ok", value: undefined }),
});

const SLICED_PATHS = [
  REPOSITORY_PROJECTION,
  PACKAGE_A_SLICE_FILE,
  PACKAGE_A_FOLDER,
  LEGACY_IN_PACKAGE_A,
  LEGACY_FROM_PACKAGE_A,
] as const;

describe("sliceTextOf", () => {
  it("imports the plugin relative to the package folder and keeps only that package's records, re-pathed to it", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const built = everyOk({
      entries: [PACKAGE_A_FOLDER, LEGACY_IN_PACKAGE_A, ADAPTER, LEGACY_FROM_PACKAGE_A] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [packageFolder, legacyInPackageA, adapter, legacyFromPackageA] = built.value;
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder };
    const carveOutInLegacy = {
      ...CARVE_OUT_IN_LEGACY,
      clause: classSyntax.value,
      file: legacyInPackageA,
    };
    const authorisedInRootSource = {
      ...AUTHORISED_IN_ROOT_SOURCE,
      clause: classSyntax.value,
      file: adapter,
    };
    const packageASlice = createPackageASlice({
      classSyntax: classSyntax.value,
      legacyFromPackageA,
    });

    const sliceText = sliceTextOf({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [carveOutInLegacy, authorisedInRootSource],
      origin: { ...ORIGIN, repoRoot, installRoot },
      root: packageA,
    });

    expect(sliceText).toEqual({ outcome: "ok", value: packageASlice });
  });

  it("imports each module a namespace draws on once, in the order its clauses name them, with the namespace plugin from the install", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const loopsClause: ProjectionClause = {
      ...CLASS_CLAUSE,
      address: classSyntax.value,
      ruleId: "hone/no-for-of",
      rule: "no-for-of",
      source: {
        kind: "module",
        pieceRoot: "/repo/mechanisms/eslint/CD-15",
        pluginModule: "cd15.eslint-plugin.ts",
      },
    };
    const thisClause: ProjectionClause = {
      ...CLASS_CLAUSE,
      address: classSyntax.value,
      ruleId: "hone/no-this",
      rule: "no-this",
    };

    const slice = sliceTextOf({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }, loopsClause, thisClause],
      records: [],
      origin: { ...ORIGIN, repoRoot, installRoot },
      root: REPOSITORY,
    });

    expect(slice).toEqual({
      outcome: "ok",
      value: `import piece0_create from "./node_modules/@hailstails/hone/src/namespace-plugin.ts";
import piece0_0 from "./mechanisms/eslint/CD-14/cd14.eslint-plugin.ts";
import piece0_1 from "./mechanisms/eslint/CD-15/cd15.eslint-plugin.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0_create({ namespace: "hone", rules: { "no-class-authoring": piece0_0.rules["no-class-authoring"], "no-for-of": piece0_1.rules["no-for-of"], "no-this": piece0_0.rules["no-this"] } }) },
    rules: { "hone/no-class-authoring": "error", "hone/no-for-of": "error", "hone/no-this": "error" },
  },
];
`,
    });
  });

  it("gives the repository root every record with root-relative paths and a root-relative import", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const built = everyOk({
      entries: [LEGACY_IN_PACKAGE_A, ADAPTER] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [legacyInPackageA, adapter] = built.value;
    const carveOutInLegacy = {
      ...CARVE_OUT_IN_LEGACY,
      clause: classSyntax.value,
      file: legacyInPackageA,
    };
    const authorisedInRootSource = {
      ...AUTHORISED_IN_ROOT_SOURCE,
      clause: classSyntax.value,
      file: adapter,
    };

    const sliceText = sliceTextOf({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [carveOutInLegacy, authorisedInRootSource],
      origin: { ...ORIGIN, repoRoot, installRoot },
      root: REPOSITORY,
    });

    expect(sliceText).toEqual({
      outcome: "ok",
      value: projectionText({
        namespacePluginSpecifier: "./node_modules/@hailstails/hone/src/namespace-plugin.ts",
        selectedPieces: [
          {
            ...createPackagePiece({ classSyntax: classSyntax.value }),
            pluginImports: ["./mechanisms/eslint/CD-14/cd14.eslint-plugin.ts"],
          },
        ],
        records: [carveOutInLegacy, authorisedInRootSource],
      }),
    });
  });

  it("is piece-invalid when the piece is on another drive from the package it would be imported into", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({
      entries: [WINDOWS_REPO_ROOT, WINDOWS_INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [windowsRepoRoot, windowsInstallRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const packageFolderPath = createRepoPath(PACKAGE_A_FOLDER);
    assert(packageFolderPath.outcome === "ok");
    const packageFolder = packageFolderPath.value;
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder };

    const sliceText = sliceTextOf({
      projectionFile: projectionFile.value,
      clauses: [
        {
          ...CLASS_CLAUSE,
          address: classSyntax.value,
          source: { ...CLASS_MODULE, pieceRoot: "D:\\pieces\\CD-14" },
        },
      ],
      records: [],
      origin: { ...WINDOWS_ORIGIN, repoRoot: windowsRepoRoot, installRoot: windowsInstallRoot },
      root: packageA,
    });

    expect(sliceText).toMatchObject({
      outcome: "failed",
      error: { kind: "piece-invalid", pieceRoot: "D:\\pieces\\CD-14" },
    });
  });
});

describe("createNamespaceImports", () => {
  it("groups each namespace's sources and imports each from the given folder, a reused source by its package entry", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({
      entries: ["/repo/packages/a", "/install", REPO_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [packageFolder, installRoot, repoRoot] = roots.value;
    const explicitAny: ProjectionClause = {
      ...CLASS_CLAUSE,
      address: classSyntax.value,
      ruleId: "hone-cd1/no-explicit-any",
      pluginNamespace: "hone-cd1",
      rule: "no-explicit-any",
      source: { kind: "reused", reuses: "typescript-eslint" },
    };
    const implicitAnyLet: ProjectionClause = {
      ...explicitAny,
      ruleId: "hone-cd1/implicit-any-let",
      rule: "implicit-any-let",
      source: {
        kind: "module",
        pieceRoot: "/install/src/infrastructure/engines/protocol/plugin-rules",
        pluginModule: "implicit-any-let.js",
      },
    };

    const namespaces = createNamespaceImports({
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }, explicitAny, implicitAnyLet],
      importingDirectory: packageFolder,
      origin: {
        ...ORIGIN,
        repoRoot,
        installRoot,
        install: { form: "package", root: "/install", name: "@hailstails/hone" },
      },
    });

    expect(namespaces).toEqual({
      outcome: "ok",
      value: [
        {
          namespace: "hone",
          sources: ["../../mechanisms/eslint/CD-14/cd14.eslint-plugin.ts"],
          rules: [{ rule: "no-class-authoring", source: 0 }],
        },
        {
          namespace: "hone-cd1",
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

describe("listPackageSliceProblems", () => {
  it("names a package slice that is absent as missing", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const built = everyOk({
      entries: [PACKAGE_A_SLICE_FILE, PACKAGE_A_FOLDER, LEGACY_IN_PACKAGE_A] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [packageASliceFile, packageFolder, legacyInPackageA] = built.value;
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder };
    const carveOutInLegacy = {
      ...CARVE_OUT_IN_LEGACY,
      clause: classSyntax.value,
      file: legacyInPackageA,
    };

    const packageSliceProblems = listPackageSliceProblems({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [carveOutInLegacy],
      origin: { ...ORIGIN, repoRoot, installRoot },
      projectionFiles: createProjectionFiles({
        states: new Map([[packageASliceFile, ABSENT]]),
      }),
      roots: [REPOSITORY, packageA],
    });

    expect(packageSliceProblems).toEqual({
      outcome: "ok",
      value: [{ slice: "packages/a/team.eslint.mjs", state: "missing" }],
    });
  });

  it("fails as the projection files fail when the package slices cannot be read", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const built = everyOk({
      entries: [PACKAGE_A_SLICE_FILE, PACKAGE_A_FOLDER, LEGACY_IN_PACKAGE_A] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [packageASliceFile, packageFolder, legacyInPackageA] = built.value;
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder };
    const carveOutInLegacy = {
      ...CARVE_OUT_IN_LEGACY,
      clause: classSyntax.value,
      file: legacyInPackageA,
    };

    const packageSliceProblems = listPackageSliceProblems({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [carveOutInLegacy],
      origin: { ...ORIGIN, repoRoot, installRoot },
      projectionFiles: {
        ...createProjectionFiles({ states: new Map() }),
        currentOf: vi.fn<ProjectionFiles["currentOf"]>().mockReturnValue({
          outcome: "failed",
          error: { kind: "file-unreadable", file: packageASliceFile, detail: "EACCES" },
        }),
      },
      roots: [REPOSITORY, packageA],
    });

    expect(packageSliceProblems).toEqual({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file: "packages/a/team.eslint.mjs",
        detail: "EACCES",
      },
    });
  });

  it("names a package slice whose bytes differ from its generation as out-of-date", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const built = everyOk({
      entries: [
        REPOSITORY_PROJECTION,
        PACKAGE_A_SLICE_FILE,
        PACKAGE_A_FOLDER,
        LEGACY_IN_PACKAGE_A,
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [repositoryProjection, packageASliceFile, packageFolder, legacyInPackageA] = built.value;
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder };
    const carveOutInLegacy = {
      ...CARVE_OUT_IN_LEGACY,
      clause: classSyntax.value,
      file: legacyInPackageA,
    };

    const packageSliceProblems = listPackageSliceProblems({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [carveOutInLegacy],
      origin: { ...ORIGIN, repoRoot, installRoot },
      projectionFiles: createProjectionFiles({
        states: new Map([
          [repositoryProjection, ABSENT],
          [
            packageASliceFile,
            createPresentProjection(createEmptyPackageSlice({ classSyntax: classSyntax.value })),
          ],
        ]),
      }),
      roots: [REPOSITORY, packageA],
    });

    expect(packageSliceProblems).toEqual({
      outcome: "ok",
      value: [{ slice: "packages/a/team.eslint.mjs", state: "out-of-date" }],
    });
  });

  it("names nothing and asks for no slice when no config root is a package", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const projectionFiles = createProjectionFiles({
      states: new Map(),
    });

    const packageSliceProblems = listPackageSliceProblems({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [],
      origin: { ...ORIGIN, repoRoot, installRoot },
      projectionFiles,
      roots: [REPOSITORY],
    });

    expect(packageSliceProblems).toEqual({ outcome: "ok", value: [] });
    expect(projectionFiles.currentOf).not.toHaveBeenCalled();
  });

  it("names nothing for a current package slice and never reads or names the repository root's projection", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const built = everyOk({
      entries: [
        PACKAGE_A_SLICE_FILE,
        PACKAGE_A_FOLDER,
        LEGACY_IN_PACKAGE_A,
        LEGACY_FROM_PACKAGE_A,
      ] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [packageASliceFile, packageFolder, legacyInPackageA, legacyFromPackageA] = built.value;
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder };
    const carveOutInLegacy = {
      ...CARVE_OUT_IN_LEGACY,
      clause: classSyntax.value,
      file: legacyInPackageA,
    };
    const packageASlice = createPackageASlice({
      classSyntax: classSyntax.value,
      legacyFromPackageA,
    });
    const projectionFiles = createProjectionFiles({
      states: new Map([[packageASliceFile, createPresentProjection(packageASlice)]]),
    });

    const packageSliceProblems = listPackageSliceProblems({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [carveOutInLegacy],
      origin: { ...ORIGIN, repoRoot, installRoot },
      projectionFiles,
      roots: [REPOSITORY, packageA],
    });

    expect(packageSliceProblems).toEqual({ outcome: "ok", value: [] });
    expect(projectionFiles.currentOf).toHaveBeenCalledExactlyOnceWith({
      files: [PACKAGE_A_SLICE_FILE],
    });
  });
});

describe("slicedProjectionWrites over the config roots", () => {
  it("asks once for the state of every config root's slice", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const built = everyOk({
      entries: [OLD_SLICE_FILE, PACKAGE_A_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [oldSliceFile, packageFolder] = built.value;
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder };
    const projectionFiles = createProjectionFiles({
      states: new Map(),
    });

    slicedProjectionWrites({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [],
      origin: { ...ORIGIN, repoRoot, installRoot },
      projectionFiles,
      roots: [REPOSITORY, packageA],
      trackedPaths: [oldSliceFile],
    });

    expect(projectionFiles.currentOf).toHaveBeenCalledExactlyOnceWith({
      files: [REPOSITORY_PROJECTION, PACKAGE_A_SLICE_FILE, OLD_PACKAGE_SLICE_FILE],
    });
  });

  it("writes one slice per config root, the repository root first, each at its own folder", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const built = everyOk({ entries: SLICED_PATHS, resolve: createRepoPath });
    assert(built.outcome === "ok");
    const [
      repositoryProjection,
      packageASliceFile,
      packageFolder,
      legacyInPackageA,
      legacyFromPackageA,
    ] = built.value;
    const packageASlice = createPackageASlice({
      classSyntax: classSyntax.value,
      legacyFromPackageA,
    });
    const projectionFiles = {
      ...createProjectionFiles({ states: new Map() }),
      writeAt: vi
        .fn<ProjectionFiles["writeAt"]>()
        .mockReturnValueOnce({
          outcome: "ok",
          value: { path: repositoryProjection, effect: "written" },
        })
        .mockReturnValueOnce({
          outcome: "ok",
          value: { path: packageASliceFile, effect: "written" },
        }),
    };

    const writes = slicedProjectionWrites({
      projectionFile: repositoryProjection,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [{ ...CARVE_OUT_IN_LEGACY, clause: classSyntax.value, file: legacyInPackageA }],
      origin: { ...ORIGIN, repoRoot, installRoot },
      projectionFiles,
      roots: [REPOSITORY, { placement: "package", directory: packageFolder }],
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
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(DEFAULT_PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const oldSliceFilePath = createRepoPath(OLD_SLICE_FILE);
    assert(oldSliceFilePath.outcome === "ok");
    const oldSliceFile = oldSliceFilePath.value;
    const projectionFiles = createProjectionFiles({
      states: new Map([
        [
          oldSliceFile,
          createPresentProjection(createEmptyPackageSlice({ classSyntax: classSyntax.value })),
        ],
      ]),
    });

    const writes = slicedProjectionWrites({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [],
      origin: { ...ORIGIN, repoRoot, installRoot },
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
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(DEFAULT_PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const oldSliceFilePath = createRepoPath(OLD_SLICE_FILE);
    assert(oldSliceFilePath.outcome === "ok");
    const oldSliceFile = oldSliceFilePath.value;
    const projectionFiles = createProjectionFiles({
      states: new Map([[oldSliceFile, createPresentProjection("export default [];\n")]]),
    });

    const writes = slicedProjectionWrites({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [],
      origin: { ...ORIGIN, repoRoot, installRoot },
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

describe("slicedProjectionWrites when a stale slice cannot be removed", () => {
  it("fails as the projection files fail when a stale slice cannot be removed", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({ entries: ROOTS, resolve: createAbsoluteRoot });
    assert(roots.outcome === "ok");
    const [repoRoot, installRoot] = roots.value;
    const projectionFile = createRepoPath(DEFAULT_PROJECTION_FILE);
    assert(projectionFile.outcome === "ok");
    const oldSliceFilePath = createRepoPath(OLD_SLICE_FILE);
    assert(oldSliceFilePath.outcome === "ok");
    const oldSliceFile = oldSliceFilePath.value;
    const projectionFiles = {
      ...createProjectionFiles({
        states: new Map([
          [
            oldSliceFile,
            createPresentProjection(createEmptyPackageSlice({ classSyntax: classSyntax.value })),
          ],
        ]),
      }),
      removeAt: vi.fn<ProjectionFiles["removeAt"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "tool-failed", detail: "EPERM" },
      }),
    };

    const writes = slicedProjectionWrites({
      projectionFile: projectionFile.value,
      clauses: [{ ...CLASS_CLAUSE, address: classSyntax.value }],
      records: [],
      origin: { ...ORIGIN, repoRoot, installRoot },
      projectionFiles,
      roots: [REPOSITORY],
      trackedPaths: [oldSliceFile],
    });

    expect(writes).toEqual({ outcome: "failed", error: { kind: "tool-failed", detail: "EPERM" } });
  });
});

describe("slicedProjectionWrites on Windows paths", () => {
  it("writes a package slice at its repository path, importing the piece by a forward-slash path from the package folder", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const roots = everyOk({
      entries: [WINDOWS_REPO_ROOT, WINDOWS_INSTALL_ROOT] as const,
      resolve: createAbsoluteRoot,
    });
    assert(roots.outcome === "ok");
    const [windowsRepoRoot, windowsInstallRoot] = roots.value;
    const projectionFile = createRepoPath(REPOSITORY_PROJECTION);
    assert(projectionFile.outcome === "ok");
    const built = everyOk({
      entries: [PACKAGE_A_SLICE_FILE, PACKAGE_A_FOLDER] as const,
      resolve: createRepoPath,
    });
    assert(built.outcome === "ok");
    const [packageASliceFile, packageFolder] = built.value;
    const packageA: ConfigRoot = { placement: "package", directory: packageFolder };
    const projectionFiles = {
      ...createProjectionFiles({ states: new Map() }),
      writeAt: vi.fn<ProjectionFiles["writeAt"]>().mockReturnValue({
        outcome: "ok",
        value: { path: packageASliceFile, effect: "written" },
      }),
    };

    const writes = slicedProjectionWrites({
      projectionFile: projectionFile.value,
      clauses: [
        {
          ...CLASS_CLAUSE,
          address: classSyntax.value,
          source: { ...CLASS_MODULE, pieceRoot: "C:\\repo\\mechanisms\\eslint\\CD-14" },
        },
      ],
      records: [],
      origin: { ...WINDOWS_ORIGIN, repoRoot: windowsRepoRoot, installRoot: windowsInstallRoot },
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
            text: createEmptyPackageSlice({ classSyntax: classSyntax.value }),
          },
        ],
      ],
    });
  });
});

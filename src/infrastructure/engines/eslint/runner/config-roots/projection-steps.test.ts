import { assert, describe, expect, it, vi } from "vitest";

import type {
  OffBlock,
  ProjectionRuleInput,
  ProjectionStepsRequest,
} from "../../../../../application/ports/engine/projection-steps.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { areAbsolutePaths } from "../../../../../domain/repository/absolute-paths.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createProjectionSteps } from "./projection-steps.ts";

const ROOTS = {
  repoRoot: "/repo",
  installRoot: "/repo/node_modules/@hailstails/hone",
} as const;
const PIECE_ROOT =
  "/repo/node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword";
const LOOPS_PIECE_ROOT =
  "/repo/node_modules/@hailstails/hone/infrastructure/engines/eslint/loop-keyword/loop-statement";
const SETTINGS_FILE = "disciplines.json";

const CLASS_SETTINGS = {
  pluginNamespace: "hone",
  pluginModule: "class-authoring.ts",
  rule: "no-class-authoring",
};

const LOOPS_IN_HONE_SETTINGS = {
  pluginNamespace: "hone",
  pluginModule: "loops.ts",
  rule: "no-for-of",
};

const ROOT_PROJECTION_WITH_PACKAGE_LOCATION = `import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/authored-class-or-this#class-keyword",
    files: [
      "packages/a/src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const PACKAGE_A_SLICE = `import piece0 from "../../node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/authored-class-or-this#class-keyword",
    files: [
      "src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`;

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/repo" });

const createRule = (request: {
  readonly pieceRoot: string;
  readonly settings: unknown;
  readonly edition: Edition;
}): ProjectionRuleInput => ({ ...request, checkOptions: { kind: "piece" } });

const createRequest = (request: {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly projectionFile: RepoPath;
  readonly trackedPaths: readonly RepoPath[];
  readonly declaredConfigRoots: readonly RepoPath[];
  readonly rules: readonly ProjectionRuleInput[];
}): ProjectionStepsRequest => ({ ...request, settingsFile: SETTINGS_FILE });

const createFactoryOffBlock = (request: { readonly files: readonly RepoPath[] }): OffBlock => ({
  category: "file-records",
  label: "authored-class-or-this#class-keyword",
  ruleIds: ["hone/no-class-authoring"],
  scope: { kind: "files", files: request.files },
});

const createStepsReading = (request: { readonly fileText: FileTextPort }) =>
  createProjectionSteps({
    fileText: request.fileText,
    fileRemoval: { remove: vi.fn() },
    path: POSIX_PATH,
    moduleExtension: ".ts",
  });

const ABSENT_SETTINGS_READ: ReturnType<FileTextPort["read"]> = {
  outcome: "failed",
  error: { kind: "unreadable", path: "/repo/disciplines.json", detail: "absent" },
};

const WINDOWS_ROOTS = {
  repoRoot: "C:\\repo",
  installRoot: "C:\\repo\\node_modules\\@hailstails\\hone",
} as const;

const createWindowsSteps = (request: { readonly fileText: FileTextPort }) =>
  createProjectionSteps({
    fileText: request.fileText,
    fileRemoval: { remove: vi.fn() },
    path: createPathPort({ flavour: "windows", workingDirectory: () => "C:\\repo" }),
    moduleExtension: ".ts",
  });

const createFileText = () => ({
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({
    outcome: "failed",
    error: { kind: "unreadable", path: "/repo/absent", detail: "absent" },
  }),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

describe("createProjectionSteps writing the projection", () => {
  it("uses the edition two options in the projection", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const fileText = createFileText();
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: secondEdition.value,
      settings: {
        ...CLASS_SETTINGS,
        options: [{ max: 1 }],
        optionsByEdition: { "2": [{ max: 2 }] },
      },
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: { outcome: "ok", value: [{ path: built.value, effect: "written" }] },
      writes: [
        [
          {
            path: "/repo/disciplines.eslint.mjs",
            text: `import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": ["error",{"max":2}] },
  },
];
`,
          },
        ],
      ],
    });
  });

  it.each([
    {
      edition: "2",
      reuses: "typescript-eslint",
      text: 'import piece0 from "./node_modules/@hailstails/hone/src/reused-typescript-eslint-rules.ts";\n\nexport default [\n  {\n    name: "hone-core/piece/acme",\n    files: ["**/*.{ts,tsx,mts,cts}"],\n    plugins: { "acme": piece0 },\n    rules: { "acme/naming-convention": "error" },\n  },\n];\n',
    },
    {
      edition: "3",
      reuses: "typescript-eslint-extended",
      text: 'import piece0 from "./node_modules/@hailstails/hone/src/reused-typescript-eslint-extended-rules.ts";\n\nexport default [\n  {\n    name: "hone-core/piece/acme",\n    files: ["**/*.{ts,tsx,mts,cts}"],\n    plugins: { "acme": piece0 },\n    rules: { "acme/naming-convention": "error" },\n  },\n];\n',
    },
  ] as const)("imports the reused rules edition $edition reaches, $reuses", async (row) => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const edition = createEdition(row.edition);
    assert(edition.outcome === "ok");
    const fileText = createFileText();
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: edition.value,
      settings: {
        pluginNamespace: "acme",
        reuses: "typescript-eslint",
        reusesByEdition: { "3": "typescript-eslint-extended" },
        rule: "naming-convention",
      },
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: { outcome: "ok", value: [{ path: built.value, effect: "written" }] },
      writes: [[{ path: "/repo/disciplines.eslint.mjs", text: row.text }]],
    });
  });

  it("writes the projection generated from the rules and off blocks to the projection file at the repository root", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = { projectionFile: "disciplines.eslint.mjs", factory: "src/factory.ts" } as const;
    assert(areRepoPaths(built));
    const { projectionFile, factory } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule],
    });
    const offBlock = createFactoryOffBlock({ files: [factory] });

    const written = await steps.write({ ...request, offBlocks: [offBlock] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: { outcome: "ok", value: [{ path: projectionFile, effect: "written" }] },
      writes: [
        [
          {
            path: "/repo/disciplines.eslint.mjs",
            text: `import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
  {
    name: "hone-core/file-records/authored-class-or-this#class-keyword",
    files: [
      "src/factory.ts",
    ],
    rules: { "hone/no-class-authoring": "off" },
  },
];
`,
          },
        ],
      ],
    });
  });

  it("writes the projection at the file it is handed", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("team.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createStepsReading({ fileText: createFileText() });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    expect(written).toEqual({
      outcome: "ok",
      value: [{ path: built.value, effect: "written" }],
    });
  });

  it("imports a shipped piece of a packaged core install by the package name the core install gives", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.read.mockReturnValueOnce({ outcome: "ok", value: '{ "name": "@hailstails/hone" }' });
    const steps = createProjectionSteps({
      fileText,
      fileRemoval: { remove: vi.fn() },
      path: POSIX_PATH,
      moduleExtension: ".js",
    });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule],
    });

    await steps.write({ ...request, offBlocks: [] });

    const writes = fileText.write.mock.calls;

    expect(writes).toEqual([
      [
        {
          path: "/repo/disciplines.eslint.mjs",
          text: `import piece0 from "@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`,
        },
      ],
    ]);
  });

  it("passes on that the core install cannot be named, writing nothing", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.read.mockReturnValueOnce({ outcome: "ok", value: "{}" });
    const steps = createProjectionSteps({
      fileText,
      fileRemoval: { remove: vi.fn() },
      path: POSIX_PATH,
      moduleExtension: ".js",
    });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: {
        outcome: "failed",
        error: [
          {
            kind: "tool-failed",
            detail: {
              kind: "install-manifest-unnamed",
              manifest: "/repo/node_modules/@hailstails/hone/package.json",
            },
          },
        ],
      },
      writes: [],
    });
  });
});

describe("createProjectionSteps writing the selected pieces", () => {
  it("is piece-invalid when two selected rules share one rule id, writing nothing", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule, rule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: {
        outcome: "failed",
        error: [
          {
            kind: "piece-invalid",
            pieceRoot: PIECE_ROOT,
            detail: {
              kind: "rule-selected-twice",
              namespace: "hone",
              rule: "no-class-authoring",
            },
          },
        ],
      },
      writes: [],
    });
  });

  it("writes two pieces whose rules share one plugin namespace from different modules", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createStepsReading({ fileText: createFileText() });
    const classRule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const loopsRule = createRule({
      pieceRoot: LOOPS_PIECE_ROOT,
      edition: firstEdition.value,
      settings: LOOPS_IN_HONE_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [classRule, loopsRule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    expect(written).toEqual({
      outcome: "ok",
      value: [{ path: built.value, effect: "written" }],
    });
  });

  it("is piece-invalid naming a rule two pieces select", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createStepsReading({ fileText: createFileText() });
    const classRule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const sharedRuleLoops = createRule({
      pieceRoot: LOOPS_PIECE_ROOT,
      edition: firstEdition.value,
      settings: { ...LOOPS_IN_HONE_SETTINGS, rule: "no-class-authoring" },
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [classRule, sharedRuleLoops],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    expect(written).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: LOOPS_PIECE_ROOT,
          detail: { kind: "rule-selected-twice", namespace: "hone", rule: "no-class-authoring" },
        },
      ],
    });
  });

  it("is piece-invalid for a piece on another drive from the repository, naming its piece root and writing nothing", async () => {
    assert(areAbsolutePaths(WINDOWS_ROOTS));
    const { repoRoot, installRoot } = WINDOWS_ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const steps = createWindowsSteps({ fileText });
    const otherDrivePiece = createRule({
      pieceRoot: "D:\\dc\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [otherDrivePiece],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: {
        outcome: "failed",
        error: [
          {
            kind: "piece-invalid",
            pieceRoot:
              "D:\\dc\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
            detail: { kind: "on-another-root" },
          },
        ],
      },
      writes: [],
    });
  });

  it("is piece-invalid for a piece whose settings hold no rule, naming the field", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createStepsReading({ fileText: createFileText() });
    const rulelessPiece = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: { pluginNamespace: "acme", pluginModule: "plugin.ts" },
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rulelessPiece],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    expect(written).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot: PIECE_ROOT,
          detail: {
            kind: "settings-refused",
            fields: [{ kind: "field-refused", path: ["rule"], refusal: { kind: "missing" } }],
          },
        },
      ],
    });
  });
});

describe("createProjectionSteps writing package projection slices", () => {
  it("projects the root projection and each package's slice, the package's off blocks relative to its folder", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "team.eslint.mjs",
      packageFactory: "packages/a/src/factory.ts",
      packageAConfig: "packages/a/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, packageFactory, packageAConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [packageAConfig],
      declaredConfigRoots: [],
      rules: [rule],
    });
    const offBlock = createFactoryOffBlock({ files: [packageFactory] });

    const written = await steps.write({ ...request, offBlocks: [offBlock] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: {
        outcome: "ok",
        value: [
          { path: "team.eslint.mjs", effect: "written" },
          { path: "packages/a/team.eslint.mjs", effect: "written" },
        ],
      },
      writes: [
        [{ path: "/repo/team.eslint.mjs", text: ROOT_PROJECTION_WITH_PACKAGE_LOCATION }],
        [{ path: "/repo/packages/a/team.eslint.mjs", text: PACKAGE_A_SLICE }],
      ],
    });
  });

  it("projects only the root slice for a folder with a tracked config when ESLint resolves every file from the root config", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageAConfig: "packages/a/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, packageAConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.read
      .mockReturnValueOnce(ABSENT_SETTINGS_READ)
      .mockReturnValueOnce({ outcome: "ok", value: '{ "version": "9.39.5" }' });
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [packageAConfig],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: { outcome: "ok", value: [{ path: projectionFile, effect: "written" }] },
      writes: [
        [
          {
            path: "/repo/disciplines.eslint.mjs",
            text: `import piece0 from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";

export default [
  {
    name: "hone-core/piece/hone",
    files: ["**/*.{ts,tsx,mts,cts}"],
    plugins: { "hone": piece0 },
    rules: { "hone/no-class-authoring": "error" },
  },
];
`,
          },
        ],
      ],
    });
  });

  it("writes nothing when a tracked package.json cannot be read while choosing the config lookup", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageAManifest: "packages/a/package.json",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, packageAManifest } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.read
      .mockReturnValueOnce(ABSENT_SETTINGS_READ)
      .mockReturnValueOnce({ outcome: "ok", value: '{ "version": "9.39.5" }' })
      .mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: "/repo/packages/a/package.json", detail: "EACCES" },
      });
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [packageAManifest],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: {
        outcome: "failed",
        error: [{ kind: "file-unreadable", file: "packages/a/package.json", detail: "EACCES" }],
      },
      writes: [],
    });
  });

  it("still projects the slice of a root disciplines.json declares when ESLint resolves every file from the root config", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageWeb: "packages/web",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, packageWeb } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.read
      .mockReturnValueOnce(ABSENT_SETTINGS_READ)
      .mockReturnValueOnce({ outcome: "ok", value: '{ "version": "9.39.5" }' });
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [],
      declaredConfigRoots: [packageWeb],
      rules: [rule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });

    expect(written).toEqual({
      outcome: "ok",
      value: [
        { path: "disciplines.eslint.mjs", effect: "written" },
        { path: "packages/web/disciplines.eslint.mjs", effect: "written" },
      ],
    });
  });

  it("leaves a current root projection unchanged and writes the package slice that is out of date", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageFactory: "packages/a/src/factory.ts",
      packageAConfig: "packages/a/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, packageFactory, packageAConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.exists.mockReturnValue("present");
    fileText.read
      .mockReturnValueOnce(ABSENT_SETTINGS_READ)
      .mockReturnValueOnce({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/repo/node_modules/eslint/package.json",
          detail: "absent",
        },
      })
      .mockReturnValueOnce({ outcome: "ok", value: ROOT_PROJECTION_WITH_PACKAGE_LOCATION })
      .mockReturnValueOnce({ outcome: "ok", value: "export default [];\n" })
      .mockReturnValueOnce({ outcome: "ok", value: ROOT_PROJECTION_WITH_PACKAGE_LOCATION })
      .mockReturnValueOnce({ outcome: "ok", value: "export default [];\n" });
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [packageAConfig],
      declaredConfigRoots: [],
      rules: [rule],
    });
    const offBlock = createFactoryOffBlock({ files: [packageFactory] });

    const written = await steps.write({ ...request, offBlocks: [offBlock] });

    const writes = fileText.write.mock.calls;

    expect({ written, writes }).toEqual({
      written: {
        outcome: "ok",
        value: [
          { path: "disciplines.eslint.mjs", effect: "unchanged" },
          { path: "packages/a/disciplines.eslint.mjs", effect: "written" },
        ],
      },
      writes: [[{ path: "/repo/packages/a/disciplines.eslint.mjs", text: PACKAGE_A_SLICE }]],
    });
  });

  it("writes and removes nothing when one slice cannot be read", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageAConfig: "packages/a/eslint.config.mjs",
      oldSliceFile: "packages/old/disciplines.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, packageAConfig, oldSliceFile } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    fileText.exists.mockReturnValueOnce("absent").mockReturnValueOnce("present");
    fileText.read.mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: "/repo/packages/a/disciplines.eslint.mjs",
        detail: "EACCES",
      },
    });
    const remove = vi.fn();
    const steps = createProjectionSteps({
      fileText,
      fileRemoval: { remove },
      path: POSIX_PATH,
      moduleExtension: ".ts",
    });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [packageAConfig, oldSliceFile],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const written = await steps.write({ ...request, offBlocks: [] });
    const writes = fileText.write.mock.calls;
    const removals = remove.mock.calls;

    expect({ written, writes, removals }).toEqual({
      written: {
        outcome: "failed",
        error: [
          { kind: "file-unreadable", file: "packages/a/disciplines.eslint.mjs", detail: "EACCES" },
        ],
      },
      writes: [],
      removals: [],
    });
  });
});

describe("createProjectionSteps reading the planned files", () => {
  it("names the slice files for the projection file and settings file it is handed without reading them or writing", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "team.eslint.mjs",
      packageAConfig: "packages/a/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, packageAConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [packageAConfig],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const planned = await steps.readPlannedFiles(request);

    const writes = fileText.write.mock.calls;

    expect({ planned, writes }).toEqual({
      planned: { outcome: "ok", value: ["team.eslint.mjs", "packages/a/team.eslint.mjs"] },
      writes: [],
    });
  });
});

describe("createProjectionSteps refusing the pieces before planning", () => {
  it("is piece-invalid for a piece on another drive from the repository when planning the files", async () => {
    assert(areAbsolutePaths(WINDOWS_ROOTS));
    const { repoRoot, installRoot } = WINDOWS_ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createWindowsSteps({ fileText: createFileText() });
    const otherDrivePiece = createRule({
      pieceRoot: "D:\\dc\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [otherDrivePiece],
    });

    const planned = await steps.readPlannedFiles(request);

    expect(planned).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "piece-invalid",
          pieceRoot:
            "D:\\dc\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
          detail: { kind: "on-another-root" },
        },
      ],
    });
  });

  it("leaves a piece that reuses another plugin's rules out of the another-drive refusal", async () => {
    assert(areAbsolutePaths(WINDOWS_ROOTS));
    const { repoRoot, installRoot } = WINDOWS_ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createWindowsSteps({ fileText: createFileText() });
    const reusingPiece = createRule({
      pieceRoot: "D:\\dc\\infrastructure\\engines\\eslint\\authored-class-or-this\\class-keyword",
      edition: firstEdition.value,
      settings: { pluginNamespace: "acme", reuses: "typescript-eslint", rule: "max-params" },
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [reusingPiece],
    });

    const planned = await steps.readPlannedFiles(request);

    expect(planned).toEqual({ outcome: "ok", value: ["disciplines.eslint.mjs"] });
  });

  it("plans the slices of the folders outside a nested repository named by the settings file it is handed", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      nestedSettings: "fixtures/consumer/hone.config.json",
      nestedConfig: "fixtures/consumer/packages/a/eslint.config.mjs",
      packageAConfig: "packages/a/eslint.config.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, nestedSettings, nestedConfig, packageAConfig } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createStepsReading({ fileText: createFileText() });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [nestedSettings, nestedConfig, packageAConfig],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const planned = await steps.readPlannedFiles({
      ...request,
      settingsFile: "hone.config.json",
    });

    expect(planned).toEqual({
      outcome: "ok",
      value: ["disciplines.eslint.mjs", "packages/a/disciplines.eslint.mjs"],
    });
  });

  it("leaves a slice inside a nested repository named by the settings file it is handed out of the orphan sweep", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      nestedSettings: "fixtures/consumer/hone.config.json",
      nestedSlice: "fixtures/consumer/disciplines.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, nestedSettings, nestedSlice } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileText = createFileText();
    const steps = createStepsReading({ fileText });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [nestedSettings, nestedSlice],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const written = await steps.write({
      ...request,
      settingsFile: "hone.config.json",
      offBlocks: [],
    });

    expect(written).toEqual({
      outcome: "ok",
      value: [{ path: "disciplines.eslint.mjs", effect: "written" }],
    });
  });
});

describe("createProjectionSteps reading namespace plugins", () => {
  it("gives a one-source namespace as an import statement relative to the file's folder, the plugin being the import name", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageASliceFile: "packages/a/disciplines.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, packageASliceFile } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createStepsReading({ fileText: createFileText() });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const plugins = await steps.readNamespacePlugins({
      ...request,
      file: packageASliceFile,
      requested: [{ namespace: "hone", importName: "piece0" }],
    });

    expect(plugins).toEqual({
      outcome: "ok",
      value: [
        {
          namespace: "hone",
          importName: "piece0",
          imports: [
            'import piece0 from "../../node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";',
          ],
          plugin: "piece0",
          rules: ["no-class-authoring"],
        },
      ],
    });
  });

  it("gives a namespace drawing on two modules as the namespace plugin created from both, imported relative to the file's folder", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = {
      projectionFile: "disciplines.eslint.mjs",
      packageASliceFile: "packages/a/disciplines.eslint.mjs",
    } as const;
    assert(areRepoPaths(built));
    const { projectionFile, packageASliceFile } = built;
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createStepsReading({ fileText: createFileText() });
    const classRule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const loopsRule = createRule({
      pieceRoot: LOOPS_PIECE_ROOT,
      edition: firstEdition.value,
      settings: LOOPS_IN_HONE_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [classRule, loopsRule],
    });

    const plugins = await steps.readNamespacePlugins({
      ...request,
      file: packageASliceFile,
      requested: [{ namespace: "hone", importName: "piece0" }],
    });

    expect(plugins).toEqual({
      outcome: "ok",
      value: [
        {
          namespace: "hone",
          importName: "piece0",
          imports: [
            'import piece0_create from "../../node_modules/@hailstails/hone/src/namespace-plugin.ts";',
            'import piece0_0 from "../../node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";',
            'import piece0_1 from "../../node_modules/@hailstails/hone/infrastructure/engines/eslint/loop-keyword/loop-statement/loops.ts";',
          ],
          plugin:
            'piece0_create({ namespace: "hone", plugins: [piece0_0, piece0_1], selected: {"no-class-authoring":0,"no-for-of":1} })',
          rules: ["no-class-authoring", "no-for-of"],
        },
      ],
    });
  });

  it("gives a requested namespace that no rule holds as an empty namespace plugin holding no rule", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createStepsReading({ fileText: createFileText() });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const plugins = await steps.readNamespacePlugins({
      ...request,
      file: built.value,
      requested: [{ namespace: "hone-claimed-type", importName: "piece0" }],
    });

    expect(plugins).toEqual({
      outcome: "ok",
      value: [
        {
          namespace: "hone-claimed-type",
          importName: "piece0",
          imports: [
            'import piece0_create from "./node_modules/@hailstails/hone/src/namespace-plugin.ts";',
          ],
          plugin: 'piece0_create({ namespace: "hone-claimed-type", plugins: [], selected: {} })',
          rules: [],
        },
      ],
    });
  });

  it("gives the import name it is requested under", async () => {
    assert(areAbsolutePaths(ROOTS));
    const { repoRoot, installRoot } = ROOTS;
    const built = createRepoPath("disciplines.eslint.mjs");
    assert(built.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const steps = createStepsReading({ fileText: createFileText() });
    const rule = createRule({
      pieceRoot: PIECE_ROOT,
      edition: firstEdition.value,
      settings: CLASS_SETTINGS,
    });
    const request = createRequest({
      repoRoot,
      installRoot,
      projectionFile: built.value,
      trackedPaths: [],
      declaredConfigRoots: [],
      rules: [rule],
    });

    const plugins = await steps.readNamespacePlugins({
      ...request,
      file: built.value,
      requested: [{ namespace: "hone", importName: "teamPlugin" }],
    });

    expect(plugins).toEqual({
      outcome: "ok",
      value: [
        {
          namespace: "hone",
          importName: "teamPlugin",
          imports: [
            'import teamPlugin from "./node_modules/@hailstails/hone/infrastructure/engines/eslint/authored-class-or-this/class-keyword/class-authoring.ts";',
          ],
          plugin: "teamPlugin",
          rules: ["no-class-authoring"],
        },
      ],
    });
  });
});

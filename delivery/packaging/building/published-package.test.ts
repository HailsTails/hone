import { describe, expect, it, vi } from "vitest";

import type { EngineBindingsRepository } from "../../../src/application/ports/engine-bindings-repository.ts";
import type { Result } from "../../../src/domain/result.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ListedEntry } from "../../install-proof/install-proof-ports.ts";
import type { VersionOneSightsPort } from "../catalogue-pages/version-one-sights-port.ts";
import type {
  DeclarationPort,
  EmittedDeclaration,
} from "../type-declarations/package-declarations.ts";
import type { Bundle, BundledOutput, BundleFailure, BundlerPort } from "./esbuild-bundler-port.ts";
import { type PublishedPackagePorts, writePublishedPackage } from "./published-package.ts";

const STAGE = "/tmp/hailstails-hone-package-stage-1";

const DEVELOPMENT_MANIFEST =
  '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": { "zod": "4.4.3" }, "peerDependencies": { "eslint": "^9.28.0 || ^10.0.0", "typescript": ">=4.8.4 <7.0.0" }, "peerDependenciesMeta": { "eslint": { "optional": true }, "typescript": { "optional": true } }, "devDependencies": { "esbuild": "0.25.12" } }';

const LOCK = `lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      levn:
        specifier: 0.4.1
        version: 0.4.1
      zod:
        specifier: 4.4.3
        version: 4.4.3
snapshots:
  zod@4.4.3: {}
`;

const PIECE = '{ "version": 2, "settings": { "module": "loops.ts" } }';

const VERSION_ONE_NAMES = '{ "version": 1, "clauses": [], "recordKinds": {} }';

const README = "# Hone\n\n[Rules](rules/CD-15/README.md)\n";

const LICENSE = "MIT No Attribution\n";

const RULES_README = "# CD-15\n";

const DISCIPLINE = '{ "version": 1 }\n';

const WHY_CHAIN = "# Why-chain contract\n";

const SOURCE_LISTING: readonly ListedEntry[] = [
  { path: "eslint-plugin.ts", name: "eslint-plugin.ts", entryKind: "file" },
  { path: "hone.ts", name: "hone.ts", entryKind: "file" },
  {
    path: "infrastructure/upgrade/version-one-names/version-one-names.json",
    name: "version-one-names.json",
    entryKind: "file",
  },
  {
    path: "infrastructure/engines/walker/loop-keyword/loop-statement/loops.ts",
    name: "loops.ts",
    entryKind: "file",
  },
  {
    path: "infrastructure/engines/walker/loop-keyword/loop-statement/piece.json",
    name: "piece.json",
    entryKind: "file",
  },
  {
    path: "infrastructure/engines/typescript-compiler/runner/runner.ts",
    name: "runner.ts",
    entryKind: "file",
  },
  { path: "rule-set.ts", name: "rule-set.ts", entryKind: "file" },
  { path: "testing.ts", name: "testing.ts", entryKind: "file" },
  { path: "walker.ts", name: "walker.ts", entryKind: "file" },
];

const RULES_LISTING: readonly ListedEntry[] = [
  { path: "CD-15/README.md", name: "README.md", entryKind: "file" },
  { path: "CD-15/discipline.json", name: "discipline.json", entryKind: "file" },
];

const DOCS_LISTING: readonly ListedEntry[] = [
  { path: "why-chain-contract.md", name: "why-chain-contract.md", entryKind: "file" },
];

const ENTRY_DECLARATIONS: readonly EmittedDeclaration[] = [
  {
    path: "src/eslint-plugin.d.ts",
    text: "export type ChecksPlugin = 1;\n",
    specifiers: [],
    refusals: [],
  },
  {
    path: "src/namespace-plugin.d.ts",
    text: "export type NamespacePlugin = 1;\n",
    specifiers: [],
    refusals: [],
  },
  {
    path: "src/reused-eslint-rules.d.ts",
    text: "export type ReusedRules = 1;\n",
    specifiers: [],
    refusals: [],
  },
  {
    path: "src/reused-typescript-eslint-rules.d.ts",
    text: "export type ReusedRules = 1;\n",
    specifiers: [],
    refusals: [],
  },
  {
    path: "src/reused-typescript-eslint-extended-rules.d.ts",
    text: "export type ReusedRules = 1;\n",
    specifiers: [],
    refusals: [],
  },
  { path: "src/rule-set.d.ts", text: "export type RuleSet = 1;\n", specifiers: [], refusals: [] },
  {
    path: "src/testing.d.ts",
    text: "export declare const repoPathOf: 1;\n",
    specifiers: [],
    refusals: [],
  },
  {
    path: "src/walker.d.ts",
    text: 'export type { Result } from "./domain/result.js";\n',
    specifiers: ["./domain/result.js"],
    refusals: [],
  },
  {
    path: "src/domain/result.d.ts",
    text: "export type Result = 1;\n",
    specifiers: [],
    refusals: [],
  },
];

const CHUNK: BundledOutput = {
  path: "chunks/chunk-A.js",
  text: "export {};\n",
  entryPoint: undefined,
  inputs: ["src/domain/result.ts"],
  externalImports: ["typescript", "eslint/use-at-your-own-risk", "zod"],
};

const TOOL_COMMAND: BundledOutput = {
  path: "src/hone.js",
  text: "#!/usr/bin/env node\nawait run();\n",
  entryPoint: "src/hone.ts",
  inputs: ["src/hone.ts"],
  externalImports: ["node:fs"],
};

const API_WALKER: BundledOutput = {
  path: "src/walker.js",
  text: "export const folderScope = 1;\n",
  entryPoint: "src/walker.ts",
  inputs: ["src/walker.ts"],
  externalImports: ["node:fs"],
};

const API_ESLINT_PLUGIN: BundledOutput = {
  path: "src/eslint-plugin.js",
  text: "export default {};\n",
  entryPoint: "src/eslint-plugin.ts",
  inputs: ["src/eslint-plugin.ts"],
  externalImports: ["node:fs"],
};

const API_NAMESPACE_PLUGIN: BundledOutput = {
  path: "src/namespace-plugin.js",
  text: "export const createNamespacePlugin = 1;\n",
  entryPoint: "src/namespace-plugin.ts",
  inputs: ["src/namespace-plugin.ts"],
  externalImports: ["node:fs"],
};

const API_REUSED_ESLINT_RULES: BundledOutput = {
  path: "src/reused-eslint-rules.js",
  text: "export default {};\n",
  entryPoint: "src/reused-eslint-rules.ts",
  inputs: ["src/reused-eslint-rules.ts"],
  externalImports: ["eslint/use-at-your-own-risk"],
};

const API_REUSED_TYPESCRIPT_ESLINT_RULES: BundledOutput = {
  path: "src/reused-typescript-eslint-rules.js",
  text: "export default {};\n",
  entryPoint: "src/reused-typescript-eslint-rules.ts",
  inputs: ["src/reused-typescript-eslint-rules.ts"],
  externalImports: ["node:fs"],
};

const API_REUSED_TYPESCRIPT_ESLINT_EXTENDED_RULES: BundledOutput = {
  path: "src/reused-typescript-eslint-extended-rules.js",
  text: "export default {};\n",
  entryPoint: "src/reused-typescript-eslint-extended-rules.ts",
  inputs: ["src/reused-typescript-eslint-extended-rules.ts"],
  externalImports: ["node:fs"],
};

const API_RULE_SET: BundledOutput = {
  path: "src/rule-set.js",
  text: "export {};\n",
  entryPoint: "src/rule-set.ts",
  inputs: ["src/rule-set.ts"],
  externalImports: ["node:fs"],
};

const API_TESTING: BundledOutput = {
  path: "src/testing.js",
  text: "export const repoPathOf = 1;\n",
  entryPoint: "src/testing.ts",
  inputs: ["src/testing.ts"],
  externalImports: ["node:fs"],
};

const RUNNER: BundledOutput = {
  path: "src/infrastructure/engines/typescript-compiler/runner/runner.js",
  text: "export const runner = {};\n",
  entryPoint: "src/infrastructure/engines/typescript-compiler/runner/runner.ts",
  inputs: ["src/infrastructure/engines/typescript-compiler/runner/runner.ts"],
  externalImports: ["node:fs"],
};

const LOOPS: BundledOutput = {
  path: "src/infrastructure/engines/walker/loop-keyword/loop-statement/loops.js",
  text: "export const check = {};\n",
  entryPoint: "src/infrastructure/engines/walker/loop-keyword/loop-statement/loops.ts",
  inputs: ["src/infrastructure/engines/walker/loop-keyword/loop-statement/loops.ts"],
  externalImports: ["node:fs"],
};

const BUNDLE: Bundle = {
  outputs: [
    TOOL_COMMAND,
    API_WALKER,
    API_ESLINT_PLUGIN,
    API_NAMESPACE_PLUGIN,
    API_REUSED_ESLINT_RULES,
    API_REUSED_TYPESCRIPT_ESLINT_RULES,
    API_REUSED_TYPESCRIPT_ESLINT_EXTENDED_RULES,
    API_RULE_SET,
    API_TESTING,
    RUNNER,
    LOOPS,
    CHUNK,
  ],
  packageRoots: [],
};

const SHIPPED_FILES = [
  "LICENSE",
  "README.md",
  "chunks/chunk-A.js",
  "docs/why-chain-contract.md",
  "package.json",
  "rules/CD-15/README.md",
  "rules/CD-15/discipline.json",
  "rules/cases.md",
  "rules/principles.md",
  "rules/rules.md",
  "rules/typescript/checks.md",
  "rules/typescript/recipes.md",
  "rules/typescript/symptoms.md",
  "src/domain/result.d.ts",
  "src/eslint-plugin.d.ts",
  "src/eslint-plugin.js",
  "src/hone.js",
  "src/infrastructure/engines/typescript-compiler/runner/runner.js",
  "src/infrastructure/engines/walker/loop-keyword/loop-statement/loops.js",
  "src/infrastructure/engines/walker/loop-keyword/loop-statement/piece.json",
  "src/infrastructure/upgrade/version-one-names/version-one-names.json",
  "src/namespace-plugin.d.ts",
  "src/namespace-plugin.js",
  "src/reused-eslint-rules.d.ts",
  "src/reused-eslint-rules.js",
  "src/reused-typescript-eslint-extended-rules.d.ts",
  "src/reused-typescript-eslint-extended-rules.js",
  "src/reused-typescript-eslint-rules.d.ts",
  "src/reused-typescript-eslint-rules.js",
  "src/rule-set.d.ts",
  "src/rule-set.js",
  "src/testing.d.ts",
  "src/testing.js",
  "src/walker.d.ts",
  "src/walker.js",
];

const BUILT_PIECE = `{
  "version": 2,
  "settings": {
    "module": "loops.js"
  }
}
`;

const PUBLISHED_EXPORTS = `  "exports": {
    "./package.json": "./package.json",
    "./eslint-plugin": {
      "types": "./src/eslint-plugin.d.ts",
      "default": "./src/eslint-plugin.js"
    },
    "./namespace-plugin": {
      "types": "./src/namespace-plugin.d.ts",
      "default": "./src/namespace-plugin.js"
    },
    "./reused-rules/eslint": {
      "types": "./src/reused-eslint-rules.d.ts",
      "default": "./src/reused-eslint-rules.js"
    },
    "./reused-rules/typescript-eslint": {
      "types": "./src/reused-typescript-eslint-rules.d.ts",
      "default": "./src/reused-typescript-eslint-rules.js"
    },
    "./reused-rules/typescript-eslint-extended": {
      "types": "./src/reused-typescript-eslint-extended-rules.d.ts",
      "default": "./src/reused-typescript-eslint-extended-rules.js"
    },
    "./rule-set": {
      "types": "./src/rule-set.d.ts",
      "default": "./src/rule-set.js"
    },
    "./testing": {
      "types": "./src/testing.d.ts",
      "default": "./src/testing.js"
    },
    "./walker": {
      "types": "./src/walker.d.ts",
      "default": "./src/walker.js"
    }
  },
`;

const PUBLISHED_RUNTIME = `  "engines": {
    "node": "^22.18.0 || >=24"
  },
  "dependencies": {
    "zod": "^4.4.3"
  },
`;

const PUBLISHED_MANIFEST = `${PUBLISHED_EXPORTS}  "files": [
    "LICENSE",
    "README.md",
    "chunks",
    "docs",
    "rules",
    "src"
  ],
${PUBLISHED_RUNTIME}`;

const PUBLISHED_MANIFEST_WITH_CHANGELOG = `${PUBLISHED_EXPORTS}  "files": [
    "CHANGELOG.md",
    "LICENSE",
    "README.md",
    "chunks",
    "docs",
    "rules",
    "src"
  ],
${PUBLISHED_RUNTIME}`;

const CHANGELOG = "# Changelog\n\n## 0.0.0\n\n### Fixes\n\n- read the right line (#1)\n";

const WRITTEN_BUNDLE = [
  [{ path: "/out/src/hone.js", text: "#!/usr/bin/env node\nawait run();\n" }],
  [{ path: "/out/src/walker.js", text: "export const folderScope = 1;\n" }],
  [{ path: "/out/src/eslint-plugin.js", text: "export default {};\n" }],
  [{ path: "/out/src/namespace-plugin.js", text: "export const createNamespacePlugin = 1;\n" }],
  [{ path: "/out/src/reused-eslint-rules.js", text: "export default {};\n" }],
  [{ path: "/out/src/reused-typescript-eslint-rules.js", text: "export default {};\n" }],
  [
    {
      path: "/out/src/reused-typescript-eslint-extended-rules.js",
      text: "export default {};\n",
    },
  ],
  [{ path: "/out/src/rule-set.js", text: "export {};\n" }],
  [{ path: "/out/src/testing.js", text: "export const repoPathOf = 1;\n" }],
  [
    {
      path: "/out/src/infrastructure/engines/typescript-compiler/runner/runner.js",
      text: "export const runner = {};\n",
    },
  ],
  [
    {
      path: "/out/src/infrastructure/engines/walker/loop-keyword/loop-statement/loops.js",
      text: "export const check = {};\n",
    },
  ],
  [{ path: "/out/chunks/chunk-A.js", text: "export {};\n" }],
];

const WRITTEN_CONTENT = [
  [
    {
      path: "/out/src/infrastructure/upgrade/version-one-names/version-one-names.json",
      text: VERSION_ONE_NAMES,
    },
  ],
  [{ path: "/out/rules/CD-15/README.md", text: RULES_README }],
  [{ path: "/out/rules/CD-15/discipline.json", text: DISCIPLINE }],
  [{ path: "/out/docs/why-chain-contract.md", text: WHY_CHAIN }],
  [{ path: "/out/rules/principles.md", text: "# Principles\n" }],
  [{ path: "/out/rules/rules.md", text: "# Rules\n" }],
  [{ path: "/out/rules/cases.md", text: "# Cases\n" }],
  [{ path: "/out/rules/typescript/recipes.md", text: "# Recipes for TypeScript\n" }],
  [{ path: "/out/rules/typescript/symptoms.md", text: "# Symptoms in TypeScript\n" }],
  [{ path: "/out/rules/typescript/checks.md", text: "# Checks in TypeScript\n" }],
  [
    {
      path: "/out/src/infrastructure/engines/walker/loop-keyword/loop-statement/piece.json",
      text: BUILT_PIECE,
    },
  ],
  [{ path: "/out/src/domain/result.d.ts", text: "export type Result = 1;\n" }],
  [{ path: "/out/src/eslint-plugin.d.ts", text: "export type ChecksPlugin = 1;\n" }],
  [{ path: "/out/src/namespace-plugin.d.ts", text: "export type NamespacePlugin = 1;\n" }],
  [{ path: "/out/src/reused-eslint-rules.d.ts", text: "export type ReusedRules = 1;\n" }],
  [
    {
      path: "/out/src/reused-typescript-eslint-extended-rules.d.ts",
      text: "export type ReusedRules = 1;\n",
    },
  ],
  [
    {
      path: "/out/src/reused-typescript-eslint-rules.d.ts",
      text: "export type ReusedRules = 1;\n",
    },
  ],
  [{ path: "/out/src/rule-set.d.ts", text: "export type RuleSet = 1;\n" }],
  [{ path: "/out/src/testing.d.ts", text: "export declare const repoPathOf: 1;\n" }],
  [{ path: "/out/src/walker.d.ts", text: 'export type { Result } from "./domain/result.js";\n' }],
];

const bundlerReturning = (bundle: Result<Bundle, BundleFailure>): BundlerPort => ({
  bundle: vi.fn<BundlerPort["bundle"]>().mockResolvedValue(bundle),
});

const rootFilesFinding = (changelog: "present" | "absent"): PublishedPackagePorts["findRootFile"] =>
  vi
    .fn<PublishedPackagePorts["findRootFile"]>()
    .mockReturnValueOnce("present")
    .mockReturnValueOnce("absent")
    .mockReturnValueOnce("absent")
    .mockReturnValueOnce(changelog)
    .mockReturnValueOnce("present");

const shippedFilesReading = (readme: string): PublishedPackagePorts["readShippedFile"] =>
  vi
    .fn<PublishedPackagePorts["readShippedFile"]>()
    .mockReturnValueOnce({ outcome: "ok", value: readme })
    .mockReturnValueOnce({ outcome: "ok", value: LICENSE })
    .mockReturnValueOnce({ outcome: "ok", value: VERSION_ONE_NAMES })
    .mockReturnValueOnce({ outcome: "ok", value: RULES_README })
    .mockReturnValueOnce({ outcome: "ok", value: DISCIPLINE })
    .mockReturnValueOnce({ outcome: "ok", value: WHY_CHAIN });

const POSIX_PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

const createDeclarationPort = (): DeclarationPort => ({
  emit: vi.fn<DeclarationPort["emit"]>().mockResolvedValue({
    outcome: "ok",
    value: { declarations: ENTRY_DECLARATIONS, diagnostics: [] },
  }),
});

const createCatalogueSourcesStub = (): PublishedPackagePorts["createCatalogueSources"] =>
  vi.fn<PublishedPackagePorts["createCatalogueSources"]>().mockReturnValue({
    engineBindings: {
      read: vi
        .fn<EngineBindingsRepository["read"]>()
        .mockReturnValue({ outcome: "ok", value: new Map() }),
    },
    versionOneSights: {
      read: vi.fn<VersionOneSightsPort["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
      readCheckForms: () => ({ outcome: "ok", value: [] }),
    },
  });

const createPorts = (overrides: Partial<PublishedPackagePorts>): PublishedPackagePorts => ({
  path: POSIX_PATH,
  listSourceFolder: vi
    .fn<PublishedPackagePorts["listSourceFolder"]>()
    .mockReturnValueOnce({ outcome: "ok", value: SOURCE_LISTING })
    .mockReturnValueOnce({ outcome: "ok", value: RULES_LISTING })
    .mockReturnValueOnce({ outcome: "ok", value: [] })
    .mockReturnValueOnce({ outcome: "ok", value: DOCS_LISTING }),
  findRootFile: rootFilesFinding("absent"),
  readPiece: vi
    .fn<PublishedPackagePorts["readPiece"]>()
    .mockReturnValue({ outcome: "ok", value: PIECE }),
  readManifest: vi
    .fn<PublishedPackagePorts["readManifest"]>()
    .mockReturnValue({ outcome: "ok", value: DEVELOPMENT_MANIFEST }),
  readLock: vi
    .fn<PublishedPackagePorts["readLock"]>()
    .mockReturnValue({ outcome: "ok", value: LOCK }),
  readStagedSource: vi
    .fn<PublishedPackagePorts["readStagedSource"]>()
    .mockReturnValue({ outcome: "ok", value: "{}" }),
  readShippedFile: shippedFilesReading(README),
  createStage: vi
    .fn<PublishedPackagePorts["createStage"]>()
    .mockReturnValue({ outcome: "ok", value: STAGE }),
  stageTree: vi
    .fn<PublishedPackagePorts["stageTree"]>()
    .mockReturnValue({ outcome: "ok", value: null }),
  writeStagedSource: vi
    .fn<PublishedPackagePorts["writeStagedSource"]>()
    .mockReturnValue({ outcome: "ok", value: undefined }),
  removeStage: vi
    .fn<PublishedPackagePorts["removeStage"]>()
    .mockReturnValue({ outcome: "ok", value: null }),
  clearOutput: vi
    .fn<PublishedPackagePorts["clearOutput"]>()
    .mockReturnValue({ outcome: "ok", value: null }),
  makeOutputFolder: vi
    .fn<PublishedPackagePorts["makeOutputFolder"]>()
    .mockReturnValue({ outcome: "ok", value: null }),
  writeOutput: vi
    .fn<PublishedPackagePorts["writeOutput"]>()
    .mockReturnValue({ outcome: "ok", value: undefined }),
  bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
  declarations: createDeclarationPort(),
  createCatalogueSources: createCatalogueSourcesStub(),
  ...overrides,
});

describe("writePublishedPackage", () => {
  it("bundles the command, the public entries, the runners and the shipped piece modules with each peer and dependency external", async () => {
    const ports = createPorts({});

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const bundled = vi.mocked(ports.bundler.bundle).mock.calls;

    expect({ packaged, bundled }).toEqual({
      packaged: { outcome: "ok", value: { outputRoot: "/out", files: SHIPPED_FILES } },
      bundled: [
        [
          {
            sourceRoot: "/tmp/hailstails-hone-package-stage-1/source",
            entryPoints: [
              "src/hone.ts",
              "src/eslint-plugin.ts",
              "src/namespace-plugin.ts",
              "src/reused-eslint-rules.ts",
              "src/reused-typescript-eslint-rules.ts",
              "src/reused-typescript-eslint-extended-rules.ts",
              "src/rule-set.ts",
              "src/testing.ts",
              "src/walker.ts",
              "src/infrastructure/engines/typescript-compiler/runner/runner.ts",
              "src/infrastructure/engines/walker/loop-keyword/loop-statement/loops.ts",
            ],
            external: ["eslint", "eslint/*", "typescript", "typescript/*", "zod", "zod/*"],
            target: "node22.18",
          },
        ],
      ],
    });
  });

  it.each([
    {
      shipped: "with no changelog",
      findRootFile: rootFilesFinding("absent"),
      readShippedFile: shippedFilesReading(README),
      files: SHIPPED_FILES,
      written: [
        [{ path: "/out/package.json", text: expect.stringContaining(PUBLISHED_MANIFEST) }],
        ...WRITTEN_BUNDLE,
        [{ path: "/out/README.md", text: README }],
        [{ path: "/out/LICENSE", text: LICENSE }],
        ...WRITTEN_CONTENT,
      ],
    },
    {
      shipped: "with the changelog the release writes, though it names the version being built",
      findRootFile: rootFilesFinding("present"),
      readShippedFile: vi
        .fn<PublishedPackagePorts["readShippedFile"]>()
        .mockReturnValueOnce({ outcome: "ok", value: README })
        .mockReturnValueOnce({ outcome: "ok", value: CHANGELOG })
        .mockReturnValueOnce({ outcome: "ok", value: LICENSE })
        .mockReturnValueOnce({ outcome: "ok", value: VERSION_ONE_NAMES })
        .mockReturnValueOnce({ outcome: "ok", value: RULES_README })
        .mockReturnValueOnce({ outcome: "ok", value: DISCIPLINE })
        .mockReturnValueOnce({ outcome: "ok", value: WHY_CHAIN }),
      files: ["CHANGELOG.md", ...SHIPPED_FILES],
      written: [
        [
          {
            path: "/out/package.json",
            text: expect.stringContaining(PUBLISHED_MANIFEST_WITH_CHANGELOG),
          },
        ],
        ...WRITTEN_BUNDLE,
        [{ path: "/out/README.md", text: README }],
        [{ path: "/out/CHANGELOG.md", text: CHANGELOG }],
        [{ path: "/out/LICENSE", text: LICENSE }],
        ...WRITTEN_CONTENT,
      ],
    },
  ])(
    "clears the output root, then writes the published manifest, the bundle, the shipped documents and data, the catalogue pages, the built pieces naming their .js modules and the declarations beside their entries, $shipped",
    async ({ findRootFile, readShippedFile, files, written }) => {
      const ports = createPorts({ findRootFile, readShippedFile });

      const packaged = await writePublishedPackage({
        ports,
        packageRoot: "/package",
        outputRoot: "/out",
      });

      const cleared = vi.mocked(ports.clearOutput).mock.calls;
      const writes = vi.mocked(ports.writeOutput).mock.calls;

      expect({ packaged, cleared, writes }).toEqual({
        packaged: { outcome: "ok", value: { outputRoot: "/out", files } },
        cleared: [[{ path: "/out" }]],
        writes: written,
      });
    },
  );

  it("reads the manifest, the lock and the shipped files under the package root", async () => {
    const ports = createPorts({});

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const manifest = vi.mocked(ports.readManifest).mock.calls;
    const lock = vi.mocked(ports.readLock).mock.calls;
    const shipped = vi.mocked(ports.readShippedFile).mock.calls;

    expect({ packaged, manifest, lock, shipped }).toEqual({
      packaged: { outcome: "ok", value: { outputRoot: "/out", files: SHIPPED_FILES } },
      manifest: [[{ path: "/package/package.json" }]],
      lock: [[{ path: "/package/pnpm-lock.yaml" }]],
      shipped: [
        [{ path: "/package/README.md" }],
        [{ path: "/package/LICENSE" }],
        [{ path: "/package/src/infrastructure/upgrade/version-one-names/version-one-names.json" }],
        [{ path: "/package/rules/CD-15/README.md" }],
        [{ path: "/package/rules/CD-15/discipline.json" }],
        [{ path: "/package/docs/why-chain-contract.md" }],
      ],
    });
  });

  it("fails naming a guide page that names the version being built when the changelog ships beside it, writing nothing", async () => {
    const ports = createPorts({
      findRootFile: rootFilesFinding("present"),
      readShippedFile: vi
        .fn<PublishedPackagePorts["readShippedFile"]>()
        .mockReturnValueOnce({ outcome: "ok", value: "# Hone\n\nVersion 0.0.0.\n" })
        .mockReturnValueOnce({ outcome: "ok", value: "# Changelog\n\n## 0.0.0\n" })
        .mockReturnValueOnce({ outcome: "ok", value: LICENSE })
        .mockReturnValueOnce({ outcome: "ok", value: VERSION_ONE_NAMES })
        .mockReturnValueOnce({ outcome: "ok", value: RULES_README })
        .mockReturnValueOnce({ outcome: "ok", value: DISCIPLINE })
        .mockReturnValueOnce({ outcome: "ok", value: WHY_CHAIN }),
    });

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const cleared = vi.mocked(ports.clearOutput).mock.calls;
    const written = vi.mocked(ports.writeOutput).mock.calls;

    expect({ packaged, cleared, written }).toEqual({
      cleared: [],
      packaged: {
        outcome: "failed",
        error: { kind: "versions-named", mentions: [{ file: "README.md", mention: "0.0.0" }] },
      },
      written: [],
    });
  });

  it.each([
    {
      failure: "a dependency is pinned to anything but the version the lock holds",
      dependencies: '{ "zod": ">=4.4.3", "levn": "0.4.0" }',
      error: {
        kind: "pins-unlocked",
        lock: "pnpm-lock.yaml",
        problems: [
          { kind: "pin-not-locked", name: "zod", pin: ">=4.4.3", locked: "4.4.3" },
          { kind: "pin-not-locked", name: "levn", pin: "0.4.0", locked: "0.4.1" },
        ],
      },
    },
    {
      failure: "the package depends on another the lock does not hold",
      dependencies: '{ "zod": "4.4.3", "other": "1.0.0" }',
      error: {
        kind: "lock-unreadable",
        path: "/package/pnpm-lock.yaml",
        fault: { kind: "dependency-unlocked", name: "other" },
      },
    },
  ])(
    "fails naming the problem when $failure, before bundling, writing nothing",
    async ({ dependencies, error }) => {
      const ports = createPorts({
        readManifest: vi.fn<PublishedPackagePorts["readManifest"]>().mockReturnValue({
          outcome: "ok",
          value: `{ "version": "0.0.0", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "dependencies": ${dependencies}, "peerDependencies": { "typescript": ">=4.8.4 <7.0.0" }, "peerDependenciesMeta": {} }`,
        }),
      });

      const packaged = await writePublishedPackage({
        ports,
        packageRoot: "/package",
        outputRoot: "/out",
      });

      const bundled = vi.mocked(ports.bundler.bundle).mock.calls;
      const cleared = vi.mocked(ports.clearOutput).mock.calls;
      const written = vi.mocked(ports.writeOutput).mock.calls;

      expect({ packaged, bundled, cleared, written }).toEqual({
        packaged: { outcome: "failed", error },
        bundled: [],
        cleared: [],
        written: [],
      });
    },
  );

  it.each([
    {
      failure: "a shipped page names a Hone version or versioned tarball",
      readme: "# Hone\n\nInstall `hailstails-hone-0.0.1.tgz`, version 0.0.0.\n",
      error: {
        kind: "versions-named",
        mentions: [
          { file: "README.md", mention: "hailstails-hone-0.0.1.tgz" },
          { file: "README.md", mention: "0.0.0" },
        ],
      },
    },
    {
      failure: "a shipped page links to a file the package does not ship",
      readme: "# Hone\n\n[Proof](tests/test-fixtures/walkthrough/)\n",
      error: {
        kind: "links-dead",
        links: [{ page: "README.md", target: "tests/test-fixtures/walkthrough" }],
      },
    },
  ])("fails naming the page when $failure, writing nothing", async ({ readme, error }) => {
    const ports = createPorts({ readShippedFile: shippedFilesReading(readme) });

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const cleared = vi.mocked(ports.clearOutput).mock.calls;
    const written = vi.mocked(ports.writeOutput).mock.calls;

    expect({ packaged, cleared, written }).toEqual({
      cleared: [],
      packaged: { outcome: "failed", error },
      written: [],
    });
  });

  it("fails naming the catalogue sources' load failure, writing nothing", async () => {
    const ports = createPorts({
      createCatalogueSources: vi
        .fn<PublishedPackagePorts["createCatalogueSources"]>()
        .mockReturnValue({
          engineBindings: {
            read: vi
              .fn<EngineBindingsRepository["read"]>()
              .mockReturnValue({ outcome: "ok", value: new Map() }),
          },
          versionOneSights: {
            read: vi.fn<VersionOneSightsPort["read"]>().mockReturnValue({
              outcome: "failed",
              error: {
                kind: "file-malformed",
                path: "/package/piece.json",
                detail: { kind: "unconverted", text: "not JSON" },
              },
            }),
            readCheckForms: () => ({ outcome: "ok", value: [] }),
          },
        }),
    });

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const cleared = vi.mocked(ports.clearOutput).mock.calls;
    const written = vi.mocked(ports.writeOutput).mock.calls;

    expect({ packaged, cleared, written }).toEqual({
      cleared: [],
      packaged: {
        outcome: "failed",
        error: {
          kind: "catalogue-pages-unrendered",
          failure: {
            kind: "catalogue-unloaded",
            failure: {
              kind: "file-malformed",
              path: "/package/piece.json",
              detail: { kind: "unconverted", text: "not JSON" },
            },
          },
        },
      },
      written: [],
    });
  });

  it("fails naming a package root it cannot resolve, writing nothing", async () => {
    const ports = createPorts({
      path: {
        ...createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        resolve: () => ({
          outcome: "failed",
          error: { kind: "working-directory-unusable", path: "/package" },
        }),
      },
    });

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const cleared = vi.mocked(ports.clearOutput).mock.calls;
    const written = vi.mocked(ports.writeOutput).mock.calls;

    expect({ packaged, cleared, written }).toEqual({
      cleared: [],
      packaged: { outcome: "failed", error: { kind: "package-root-unresolved", path: "/package" } },
      written: [],
    });
  });

  it("fails with the bundler's detail, writing nothing", async () => {
    const ports = createPorts({
      bundler: bundlerReturning({
        outcome: "failed",
        error: { kind: "bundle-failed", detail: 'Could not resolve "x"' },
      }),
    });

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const cleared = vi.mocked(ports.clearOutput).mock.calls;
    const written = vi.mocked(ports.writeOutput).mock.calls;

    expect({ packaged, cleared, written }).toEqual({
      packaged: {
        outcome: "failed",
        error: { kind: "bundle-failed", detail: 'Could not resolve "x"' },
      },
      cleared: [],
      written: [],
    });
  });

  it("fails naming a shipped piece.json that is not JSON, writing nothing", async () => {
    const ports = createPorts({
      readPiece: vi
        .fn<PublishedPackagePorts["readPiece"]>()
        .mockReturnValue({ outcome: "ok", value: "{ settings" }),
    });

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const cleared = vi.mocked(ports.clearOutput).mock.calls;
    const written = vi.mocked(ports.writeOutput).mock.calls;

    expect({ packaged, cleared, written }).toEqual({
      cleared: [],
      packaged: {
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          path: "src/infrastructure/engines/walker/loop-keyword/loop-statement/piece.json",
          detail: {
            kind: "parser-text",
            parser: "json",
            text: expect.any(String),
          },
        },
      },
      written: [],
    });
  });
  it.each([
    {
      failure: "the development manifest names no peers",
      manifest: '{ "version": "0.0.0", "dependencies": { "zod": "4.4.3" } }',
      error: {
        kind: "manifest-invalid",
        manifest: "development",
        failure: {
          kind: "manifest-invalid",
          detail: expect.stringMatching(/\bpeerDependencies\b/u),
        },
      },
    },
    {
      failure: "the development manifest names no dependencies",
      manifest: '{ "version": "0.0.0", "peerDependencies": {} }',
      error: {
        kind: "manifest-invalid",
        manifest: "development",
        failure: { kind: "manifest-invalid", detail: expect.stringMatching(/\bdependencies\b/u) },
      },
    },
    {
      failure: "the development manifest names no version",
      manifest: '{ "dependencies": { "zod": "4.4.3" }, "peerDependencies": {} }',
      error: {
        kind: "manifest-invalid",
        manifest: "development",
        failure: { kind: "manifest-invalid", detail: expect.stringMatching(/\bversion\b/u) },
      },
    },
    {
      failure: "the development manifest marks a peer optional with no boolean",
      manifest:
        '{ "version": "0.0.0", "dependencies": { "zod": "4.4.3" }, "peerDependencies": { "eslint": "^10.0.0", "typescript": ">=4.8.4" }, "peerDependenciesMeta": { "eslint": { "optional": "yes" } } }',
      error: {
        kind: "manifest-invalid",
        manifest: "development",
        failure: { kind: "manifest-invalid", detail: expect.stringMatching(/\boptional\b/u) },
      },
    },
    {
      failure: "the development manifest lacks a section the published manifest needs",
      manifest:
        '{ "version": "0.0.0", "keywords": ["disciplines"], "author": "Example Author", "dependencies": { "zod": "4.4.3" }, "peerDependencies": { "eslint": "^10.0.0", "typescript": ">=4.8.4" } }',
      error: {
        kind: "manifest-invalid",
        manifest: "published",
        failure: { kind: "manifest-invalid", detail: expect.stringMatching(/\blicense\b/u) },
      },
    },
  ])(
    "fails naming which manifest is invalid when $failure, writing nothing",
    async ({ manifest, error }) => {
      const ports = createPorts({
        readManifest: vi
          .fn<PublishedPackagePorts["readManifest"]>()
          .mockReturnValue({ outcome: "ok", value: manifest }),
      });

      const packaged = await writePublishedPackage({
        ports,
        packageRoot: "/package",
        outputRoot: "/out",
      });

      const cleared = vi.mocked(ports.clearOutput).mock.calls;
      const written = vi.mocked(ports.writeOutput).mock.calls;

      expect({ packaged, cleared, written }).toEqual({
        packaged: { outcome: "failed", error },
        cleared: [],
        written: [],
      });
    },
  );

  it("fails carrying the declaration emit's failure, writing nothing", async () => {
    const ports = createPorts({
      declarations: {
        emit: vi.fn<DeclarationPort["emit"]>().mockResolvedValue({
          outcome: "failed",
          error: {
            kind: "project-config-unread",
            path: "tsconfig.json",
            message: { kind: "parser-text", parser: "typescript", text: "Cannot read file" },
          },
        }),
      },
    });

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const cleared = vi.mocked(ports.clearOutput).mock.calls;
    const written = vi.mocked(ports.writeOutput).mock.calls;

    expect({ packaged, cleared, written }).toEqual({
      packaged: {
        outcome: "failed",
        error: {
          kind: "declarations-unbuilt",
          failure: {
            kind: "emit-failed",
            failure: {
              kind: "project-config-unread",
              path: "tsconfig.json",
              message: { kind: "parser-text", parser: "typescript", text: "Cannot read file" },
            },
          },
        },
      },
      cleared: [],
      written: [],
    });
  });
});

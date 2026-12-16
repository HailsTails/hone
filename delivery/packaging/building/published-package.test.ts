import { describe, expect, it, vi } from "vitest";

import type { EngineBindingsRepository } from "../../../src/application/ports/engine-bindings-repository.ts";
import type { Result } from "../../../src/domain/result.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { EntryDisposition } from "../../install-proof/install-proof-plan.ts";
import type { CopiedEntry, ListedEntry } from "../../install-proof/install-proof-ports.ts";
import type { CatalogueClausesPort } from "../catalogue-pages/catalogue-clauses-port.ts";
import type {
  DeclarationPort,
  EmittedDeclaration,
} from "../type-declarations/package-declarations.ts";
import type { Bundle, BundledOutput, BundleFailure, BundlerPort } from "./esbuild-bundler-port.ts";
import {
  mapEntryToStagedDisposition,
  type PublishedPackagePorts,
  writePublishedPackage,
} from "./published-package.ts";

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

const PIECE =
  '{ "version": 1, "clauses": [ { "clause": "loops", "settings": { "module": "loops.ts" } } ] }';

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
    path: "infrastructure/disciplines-file/version-one-names.json",
    name: "version-one-names.json",
    entryKind: "file",
  },
  {
    path: "infrastructure/engines/typescript-compiler/CD-15/loops.ts",
    name: "loops.ts",
    entryKind: "file",
  },
  {
    path: "infrastructure/engines/typescript-compiler/CD-15/piece.json",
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
  path: "src/infrastructure/engines/typescript-compiler/CD-15/loops.js",
  text: "export const check = {};\n",
  entryPoint: "src/infrastructure/engines/typescript-compiler/CD-15/loops.ts",
  inputs: ["src/infrastructure/engines/typescript-compiler/CD-15/loops.ts"],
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
  "rules/typescript/vocabulary.md",
  "src/domain/result.d.ts",
  "src/eslint-plugin.d.ts",
  "src/eslint-plugin.js",
  "src/hone.js",
  "src/infrastructure/disciplines-file/version-one-names.json",
  "src/infrastructure/engines/typescript-compiler/CD-15/loops.js",
  "src/infrastructure/engines/typescript-compiler/CD-15/piece.json",
  "src/infrastructure/engines/typescript-compiler/runner/runner.js",
  "src/namespace-plugin.d.ts",
  "src/namespace-plugin.js",
  "src/reused-eslint-rules.d.ts",
  "src/reused-eslint-rules.js",
  "src/reused-typescript-eslint-rules.d.ts",
  "src/reused-typescript-eslint-rules.js",
  "src/rule-set.d.ts",
  "src/rule-set.js",
  "src/testing.d.ts",
  "src/testing.js",
  "src/walker.d.ts",
  "src/walker.js",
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
    clauses: {
      read: vi.fn<CatalogueClausesPort["read"]>().mockReturnValue({ outcome: "ok", value: [] }),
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
  it("stages core's code and the files the bundler reads", async () => {
    const ports = createPorts({});

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const staged = vi.mocked(ports.stageTree).mock.calls;

    expect({ packaged, staged }).toEqual({
      packaged: { outcome: "ok", value: { outputRoot: "/out", files: SHIPPED_FILES } },
      staged: [
        [
          {
            from: "/package/src",
            to: "/tmp/hailstails-hone-package-stage-1/source/src",
            disposition: mapEntryToStagedDisposition,
          },
        ],
        [
          {
            from: "/package/rules",
            to: "/tmp/hailstails-hone-package-stage-1/source/rules",
            disposition: mapEntryToStagedDisposition,
          },
        ],
      ],
    });
  });

  it("writes the manifest and both tsconfig files into the stage for the bundler", async () => {
    const ports = createPorts({});

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const written = vi.mocked(ports.writeStagedSource).mock.calls;

    expect({ packaged, written }).toEqual({
      packaged: { outcome: "ok", value: { outputRoot: "/out", files: SHIPPED_FILES } },
      written: [
        [{ path: "/tmp/hailstails-hone-package-stage-1/source/package.json", text: "{}" }],
        [{ path: "/tmp/hailstails-hone-package-stage-1/source/tsconfig.json", text: "{}" }],
        [{ path: "/tmp/hailstails-hone-package-stage-1/source/tsconfig.base.json", text: "{}" }],
      ],
    });
  });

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
              "src/rule-set.ts",
              "src/testing.ts",
              "src/walker.ts",
              "src/infrastructure/engines/typescript-compiler/runner/runner.ts",
              "src/infrastructure/engines/typescript-compiler/CD-15/loops.ts",
            ],
            external: ["eslint", "eslint/*", "typescript", "typescript/*", "zod", "zod/*"],
            target: "node22.18",
          },
        ],
      ],
    });
  });

  it("removes the stage once the package is written", async () => {
    const ports = createPorts({});

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const removed = vi.mocked(ports.removeStage).mock.calls;

    expect({ packaged, removed }).toEqual({
      packaged: { outcome: "ok", value: { outputRoot: "/out", files: SHIPPED_FILES } },
      removed: [[{ path: STAGE }]],
    });
  });

  it.each([
    {
      index: 0,
      expected: [
        {
          path: "/out/package.json",
          text: `{
  "name": "@hailstails/hone",
  "version": "0.0.0",
  "description": "Checks a repository against the disciplines it selects, applies its recorded exceptions and prints one verdict.",
  "keywords": [
    "disciplines"
  ],
  "license": "MIT-0",
  "author": "Example Author",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/HailsTails/hone.git"
  },
  "homepage": "https://github.com/HailsTails/hone#readme",
  "bugs": {
    "url": "https://github.com/HailsTails/hone/issues"
  },
  "publishConfig": {
    "access": "public"
  },
  "type": "module",
  "bin": {
    "hone": "src/hone.js"
  },
  "exports": {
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
  "files": [
    "LICENSE",
    "README.md",
    "chunks",
    "docs",
    "rules",
    "src"
  ],
  "engines": {
    "node": "^22.18.0 || >=24"
  },
  "dependencies": {
    "zod": "^4.4.3"
  },
  "peerDependencies": {
    "eslint": "^9.28.0 || ^10.0.0",
    "typescript": ">=4.8.4 <7.0.0"
  },
  "peerDependenciesMeta": {
    "eslint": {
      "optional": true
    },
    "typescript": {
      "optional": true
    }
  }
}
`,
        },
      ],
    },
    {
      index: 1,
      expected: [{ path: "/out/src/hone.js", text: "#!/usr/bin/env node\nawait run();\n" }],
    },
    {
      index: 2,
      expected: [{ path: "/out/src/walker.js", text: "export const folderScope = 1;\n" }],
    },
    {
      index: 3,
      expected: [{ path: "/out/src/eslint-plugin.js", text: "export default {};\n" }],
    },
    {
      index: 4,
      expected: [
        {
          path: "/out/src/namespace-plugin.js",
          text: "export const createNamespacePlugin = 1;\n",
        },
      ],
    },
    {
      index: 5,
      expected: [{ path: "/out/src/reused-eslint-rules.js", text: "export default {};\n" }],
    },
    {
      index: 6,
      expected: [
        { path: "/out/src/reused-typescript-eslint-rules.js", text: "export default {};\n" },
      ],
    },
    {
      index: 7,
      expected: [{ path: "/out/src/rule-set.js", text: "export {};\n" }],
    },
    {
      index: 8,
      expected: [{ path: "/out/src/testing.js", text: "export const repoPathOf = 1;\n" }],
    },
    {
      index: 9,
      expected: [
        {
          path: "/out/src/infrastructure/engines/typescript-compiler/runner/runner.js",
          text: "export const runner = {};\n",
        },
      ],
    },
    {
      index: 10,
      expected: [
        {
          path: "/out/src/infrastructure/engines/typescript-compiler/CD-15/loops.js",
          text: "export const check = {};\n",
        },
      ],
    },
    {
      index: 11,
      expected: [{ path: "/out/chunks/chunk-A.js", text: "export {};\n" }],
    },
    {
      index: 12,
      expected: [{ path: "/out/README.md", text: README }],
    },
    {
      index: 13,
      expected: [{ path: "/out/LICENSE", text: LICENSE }],
    },
    {
      index: 14,
      expected: [
        {
          path: "/out/src/infrastructure/disciplines-file/version-one-names.json",
          text: VERSION_ONE_NAMES,
        },
      ],
    },
    {
      index: 15,
      expected: [{ path: "/out/rules/CD-15/README.md", text: RULES_README }],
    },
    {
      index: 16,
      expected: [{ path: "/out/rules/CD-15/discipline.json", text: DISCIPLINE }],
    },
    {
      index: 17,
      expected: [{ path: "/out/docs/why-chain-contract.md", text: WHY_CHAIN }],
    },
    {
      index: 18,
      expected: [{ path: "/out/rules/principles.md", text: "# Principles\n" }],
    },
    {
      index: 19,
      expected: [{ path: "/out/rules/rules.md", text: "# Rules\n" }],
    },
    {
      index: 20,
      expected: [{ path: "/out/rules/cases.md", text: "# Cases\n" }],
    },
    {
      index: 21,
      expected: [{ path: "/out/rules/typescript/recipes.md", text: "# Recipes for TypeScript\n" }],
    },
    {
      index: 22,
      expected: [{ path: "/out/rules/typescript/symptoms.md", text: "# Symptoms in TypeScript\n" }],
    },
    {
      index: 23,
      expected: [{ path: "/out/rules/typescript/checks.md", text: "# Checks in TypeScript\n" }],
    },
    {
      index: 24,
      expected: [
        { path: "/out/rules/typescript/vocabulary.md", text: "# Vocabulary for TypeScript\n" },
      ],
    },
    {
      index: 25,
      expected: [
        {
          path: "/out/src/infrastructure/engines/typescript-compiler/CD-15/piece.json",
          text: `{
  "version": 1,
  "clauses": [
    {
      "clause": "loops",
      "settings": {
        "module": "loops.js"
      }
    }
  ]
}
`,
        },
      ],
    },
    {
      index: 26,
      expected: [{ path: "/out/src/domain/result.d.ts", text: "export type Result = 1;\n" }],
    },
    {
      index: 27,
      expected: [{ path: "/out/src/eslint-plugin.d.ts", text: "export type ChecksPlugin = 1;\n" }],
    },
    {
      index: 28,
      expected: [
        { path: "/out/src/namespace-plugin.d.ts", text: "export type NamespacePlugin = 1;\n" },
      ],
    },
    {
      index: 29,
      expected: [
        { path: "/out/src/reused-eslint-rules.d.ts", text: "export type ReusedRules = 1;\n" },
      ],
    },
    {
      index: 30,
      expected: [
        {
          path: "/out/src/reused-typescript-eslint-rules.d.ts",
          text: "export type ReusedRules = 1;\n",
        },
      ],
    },
    {
      index: 31,
      expected: [{ path: "/out/src/rule-set.d.ts", text: "export type RuleSet = 1;\n" }],
    },
    {
      index: 32,
      expected: [{ path: "/out/src/testing.d.ts", text: "export declare const repoPathOf: 1;\n" }],
    },
    {
      index: 33,
      expected: [
        {
          path: "/out/src/walker.d.ts",
          text: 'export type { Result } from "./domain/result.js";\n',
        },
      ],
    },
  ])("writes call number $index in order", async ({ index, expected }) => {
    const ports = createPorts({});

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const writtenCalls = vi.mocked(ports.writeOutput).mock.calls;
    const writtenCall = writtenCalls[index];
    const writtenCount = writtenCalls.length;

    expect({ packaged, writtenCall, writtenCount }).toEqual({
      packaged: { outcome: "ok", value: { outputRoot: "/out", files: SHIPPED_FILES } },
      writtenCall: expected,
      writtenCount: 34,
    });
  });

  it("clears the output root before it writes the first file", async () => {
    const ports = createPorts({});

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const cleared = vi.mocked(ports.clearOutput).mock.calls;

    expect(packaged).toEqual({
      outcome: "ok",
      value: { outputRoot: "/out", files: SHIPPED_FILES },
    });
    expect(cleared).toEqual([[{ path: "/out" }]]);
    expect(ports.clearOutput).toHaveBeenCalledBefore(vi.mocked(ports.writeOutput));
  });

  it("lists each source folder, looks for each root file and reads each shipped piece under the package root", async () => {
    const ports = createPorts({});

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const listed = vi.mocked(ports.listSourceFolder).mock.calls;
    const found = vi.mocked(ports.findRootFile).mock.calls;
    const pieces = vi.mocked(ports.readPiece).mock.calls;

    expect({ packaged, listed, found, pieces }).toEqual({
      packaged: { outcome: "ok", value: { outputRoot: "/out", files: SHIPPED_FILES } },
      listed: [
        [{ path: "/package/src" }],
        [{ path: "/package/rules" }],
        [{ path: "/package/methods" }],
        [{ path: "/package/docs" }],
      ],
      found: [
        [{ path: "/package/README.md" }],
        [{ path: "/package/ADOPTING.md" }],
        [{ path: "/package/MIGRATING.md" }],
        [{ path: "/package/CHANGELOG.md" }],
        [{ path: "/package/LICENSE" }],
      ],
      pieces: [
        [{ path: "/package/src/infrastructure/engines/typescript-compiler/CD-15/piece.json" }],
      ],
    });
  });

  it("reads the manifest, the lock, the files staged for the bundler and the shipped files under the package root", async () => {
    const ports = createPorts({});

    const packaged = await writePublishedPackage({
      ports,
      packageRoot: "/package",
      outputRoot: "/out",
    });

    const manifest = vi.mocked(ports.readManifest).mock.calls;
    const lock = vi.mocked(ports.readLock).mock.calls;
    const staged = vi.mocked(ports.readStagedSource).mock.calls;
    const shipped = vi.mocked(ports.readShippedFile).mock.calls;

    expect({ packaged, manifest, lock, staged, shipped }).toEqual({
      packaged: { outcome: "ok", value: { outputRoot: "/out", files: SHIPPED_FILES } },
      manifest: [[{ path: "/package/package.json" }]],
      lock: [[{ path: "/package/pnpm-lock.yaml" }]],
      staged: [
        [{ path: "/package/package.json" }],
        [{ path: "/package/tsconfig.json" }],
        [{ path: "/package/tsconfig.base.json" }],
      ],
      shipped: [
        [{ path: "/package/README.md" }],
        [{ path: "/package/LICENSE" }],
        [{ path: "/package/src/infrastructure/disciplines-file/version-one-names.json" }],
        [{ path: "/package/rules/CD-15/README.md" }],
        [{ path: "/package/rules/CD-15/discipline.json" }],
        [{ path: "/package/docs/why-chain-contract.md" }],
      ],
    });
  });

  it("ships the changelog the release writes, though it names the version being built", async () => {
    const changelog = "# Changelog\n\n## 0.0.0\n\n### Fixes\n\n- read the right line (#1)\n";
    const ports = createPorts({
      findRootFile: rootFilesFinding("present"),
      readShippedFile: vi
        .fn<PublishedPackagePorts["readShippedFile"]>()
        .mockReturnValueOnce({ outcome: "ok", value: README })
        .mockReturnValueOnce({ outcome: "ok", value: changelog })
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

    expect(packaged).toEqual({
      outcome: "ok",
      value: { outputRoot: "/out", files: ["CHANGELOG.md", ...SHIPPED_FILES] },
    });
    expect(ports.writeOutput).toHaveBeenCalledWith({ path: "/out/CHANGELOG.md", text: changelog });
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
        error:
          "FAIL: a shipped page names a Hone version, which goes stale on the next release: README.md names 0.0.0",
      },
      written: [],
    });
  });

  it.each([
    {
      failure: "an output imports a package declared neither as a peer nor as a dependency",
      outputs: [
        TOOL_COMMAND,
        API_WALKER,
        API_ESLINT_PLUGIN,
        API_RULE_SET,
        API_TESTING,
        RUNNER,
        LOOPS,
        { ...CHUNK, externalImports: ["levn", "typescript"] },
      ],
      packageRoots: [],
      error:
        "FAIL: bundle: an output imports what is neither a node: builtin, a declared peer nor a declared dependency: chunks/chunk-A.js imports levn",
    },
    {
      failure: "an entry's code was moved into a shared chunk",
      outputs: [
        TOOL_COMMAND,
        API_WALKER,
        API_ESLINT_PLUGIN,
        API_NAMESPACE_PLUGIN,
        API_REUSED_ESLINT_RULES,
        API_REUSED_TYPESCRIPT_ESLINT_RULES,
        API_RULE_SET,
        API_TESTING,
        { ...RUNNER, inputs: [] },
        LOOPS,
        CHUNK,
      ],
      packageRoots: [],
      error:
        "FAIL: bundle: an entry would not find the install root from its own module: src/infrastructure/engines/typescript-compiler/runner/runner.ts is not emitted with its own code at src/infrastructure/engines/typescript-compiler/runner/runner.js",
    },
    {
      failure: "the bundle carries an installed package's code",
      outputs: BUNDLE.outputs,
      packageRoots: ["node_modules/zod"],
      error:
        "FAIL: bundle: an output carries an installed package's code, which the package imports by name instead: node_modules/zod is bundled into the package",
    },
  ])(
    "fails naming the problem when $failure, writing nothing",
    async ({ outputs, packageRoots, error }) => {
      const ports = createPorts({
        bundler: bundlerReturning({ outcome: "ok", value: { outputs, packageRoots } }),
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

  it.each([
    {
      failure: "a dependency is pinned to anything but the version core's lock holds",
      dependencies: '{ "zod": ">=4.4.3", "levn": "0.4.0" }',
      error:
        "FAIL: the root dependency pins are not the versions pnpm-lock.yaml locks: zod is pinned to >=4.4.3, not the locked 4.4.3; levn is pinned to 0.4.0, not the locked 0.4.1",
    },
    {
      failure: "core depends on a package the lock does not hold",
      dependencies: '{ "zod": "4.4.3", "other": "1.0.0" }',
      error:
        "FAIL: read /package/pnpm-lock.yaml: core depends on other, which the lock does not hold",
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
      error:
        "FAIL: a shipped page names a Hone version, which goes stale on the next release: README.md names hailstails-hone-0.0.1.tgz; README.md names 0.0.0",
    },
    {
      failure: "a shipped page links to a file the package does not ship",
      readme: "# Hone\n\n[Proof](tests/test-fixtures/walkthrough/)\n",
      error:
        "FAIL: a shipped page links to a file the package does not ship: README.md links to tests/test-fixtures/walkthrough",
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
          clauses: {
            read: vi.fn<CatalogueClausesPort["read"]>().mockReturnValue({
              outcome: "failed",
              error: { kind: "file-malformed", path: "/package/piece.json", detail: "not JSON" },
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
        error:
          "FAIL: render the catalogue pages: load failure: file-malformed /package/piece.json not JSON\n",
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
      packaged: { outcome: "failed", error: "FAIL: resolve the package root: /package" },
      written: [],
    });
  });

  it("fails with the bundler's detail, writing nothing and removing the stage", async () => {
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
    const removed = vi.mocked(ports.removeStage).mock.calls;

    expect({ packaged, cleared, written, removed }).toEqual({
      packaged: { outcome: "failed", error: 'FAIL: bundle: Could not resolve "x"' },
      cleared: [],
      written: [],
      removed: [[{ path: STAGE }]],
    });
  });

  it("fails naming a shipped piece.json that is not JSON, writing nothing", async () => {
    const ports = createPorts({
      readPiece: vi
        .fn<PublishedPackagePorts["readPiece"]>()
        .mockReturnValue({ outcome: "ok", value: "{ clauses" }),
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
        error:
          "FAIL: plan src/infrastructure/engines/typescript-compiler/CD-15/piece.json: Expected property name or '}' in JSON at position 2 (line 1 column 3)",
      },
      written: [],
    });
  });
});

describe("mapEntryToStagedDisposition", () => {
  it.each<{ readonly entry: CopiedEntry; readonly disposition: EntryDisposition }>([
    { entry: { name: "src", entryKind: "folder" }, disposition: "kept" },
    { entry: { name: "tests", entryKind: "folder" }, disposition: "left-out" },
    { entry: { name: "node_modules", entryKind: "folder" }, disposition: "left-out" },
    { entry: { name: "run-check.ts", entryKind: "file" }, disposition: "kept" },
    { entry: { name: "run-check.test.ts", entryKind: "file" }, disposition: "left-out" },
  ])("stages $entry.name as $disposition", ({ entry, disposition }) => {
    const staged = mapEntryToStagedDisposition(entry);

    expect(staged).toBe(disposition);
  });
});

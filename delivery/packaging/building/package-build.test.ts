import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { EntryDisposition } from "../../install-proof/install-proof-plan.ts";
import type {
  CopiedEntry,
  ListedEntry,
  ScratchFilesPort,
} from "../../install-proof/install-proof-ports.ts";
import type {
  DeclarationPort,
  EmittedDeclaration,
} from "../type-declarations/package-declarations.ts";
import type {
  Bundle,
  BundledOutput,
  BundleFailure,
  BundleRequest,
  BundlerPort,
} from "./esbuild-bundler-port.ts";
import { buildPackage } from "./package-build.ts";

const posixPath = createPathPort({ flavour: "posix", workingDirectory: () => "/" });

const ENTRY_DECLARATIONS: readonly EmittedDeclaration[] = [
  {
    path: "src/eslint-plugin.d.ts",
    text: "export type ChecksPlugin = 1;\n",
    specifiers: [],
    refusals: [],
  },
  {
    path: "src/namespace-plugin.d.ts",
    text: "declare const _default: 1;\nexport default _default;\n",
    specifiers: [],
    refusals: [],
  },
  {
    path: "src/reused-eslint-rules.d.ts",
    text: "declare const _default: 1;\nexport default _default;\n",
    specifiers: [],
    refusals: [],
  },
  {
    path: "src/reused-typescript-eslint-rules.d.ts",
    text: "declare const _default: 1;\nexport default _default;\n",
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

const emittingDeclarations = (request: {
  readonly declarations: readonly EmittedDeclaration[];
}): DeclarationPort => ({
  emit: () =>
    Promise.resolve({
      outcome: "ok",
      value: { declarations: request.declarations, diagnostics: [] },
    }),
});

type InMemoryFiles = {
  readonly fileText: FileTextPort;
  readonly scratch: ScratchFilesPort;
  readonly texts: () => Readonly<Record<string, string>>;
  readonly pathsUnder: (request: { readonly folder: string }) => readonly string[];
  readonly textsUnder: (request: { readonly folder: string }) => Readonly<Record<string, string>>;
};

type Placement = "inside" | "outside";

const placementOf = (request: { readonly path: string; readonly folder: string }): Placement =>
  request.path === request.folder || request.path.startsWith(`${request.folder}/`)
    ? "inside"
    : "outside";

const copyDispositionOf = (request: {
  readonly relative: string;
  readonly disposition: (entry: CopiedEntry) => EntryDisposition;
}): EntryDisposition => {
  const segments = request.relative.split("/");
  return segments.every(
    (name, index) =>
      request.disposition({
        name,
        entryKind: index === segments.length - 1 ? "file" : "folder",
      }) === "kept",
  )
    ? "kept"
    : "left-out";
};

const copiedInto = (request: {
  readonly files: ReadonlyMap<string, string>;
  readonly from: string;
  readonly to: string;
  readonly disposition: (entry: CopiedEntry) => EntryDisposition;
}): readonly (readonly [string, string])[] =>
  [...request.files.entries()]
    .filter(
      ([candidate]) =>
        placementOf({ path: candidate, folder: request.from }) === "inside" &&
        copyDispositionOf({
          relative: candidate.slice(request.from.length + 1),
          disposition: request.disposition,
        }) === "kept",
    )
    .map(([path, text]): readonly [string, string] => [
      `${request.to}${path.slice(request.from.length)}`,
      text,
    ]);

const listedUnder = (request: {
  readonly files: ReadonlyMap<string, string>;
  readonly folder: string;
}): readonly ListedEntry[] =>
  [...request.files.keys()]
    .filter((path) => path.startsWith(`${request.folder}/`))
    .sort()
    .map((path) => ({
      path: path.slice(request.folder.length + 1),
      name: path.slice(path.lastIndexOf("/") + 1),
      entryKind: "file",
    }));

const inMemoryFiles = (request: {
  readonly initial: Readonly<Record<string, string>>;
}): InMemoryFiles => {
  const files = new Map(Object.entries(request.initial));
  const temporaryRoots = { created: 0 };
  return {
    texts: () => Object.fromEntries(files),
    pathsUnder: ({ folder }) => listedUnder({ files, folder }).map((entry) => entry.path),
    textsUnder: ({ folder }) =>
      Object.fromEntries([...files.entries()].filter(([path]) => path.startsWith(`${folder}/`))),
    fileText: {
      read: ({ path }) => {
        const text = files.get(path);
        return text === undefined
          ? { outcome: "failed", error: { kind: "unreadable", path, detail: "ENOENT" } }
          : { outcome: "ok", value: text };
      },
      exists: ({ path }) => (files.has(path) ? "present" : "absent"),
      write: ({ path, text }) => {
        files.set(path, text);
        return { outcome: "ok", value: undefined };
      },
    },
    scratch: {
      createTemporaryDirectory: ({ prefix }) => {
        temporaryRoots.created += 1;
        return { outcome: "ok", value: `/tmp/${prefix}${temporaryRoots.created}` };
      },
      removeTree: ({ path }) => {
        [...files.keys()]
          .filter((candidate) => placementOf({ path: candidate, folder: path }) === "inside")
          .forEach((key) => {
            files.delete(key);
          });
        return { outcome: "ok", value: null };
      },
      makeDirectory: () => ({ outcome: "ok", value: null }),
      copyTree: ({ from, to, disposition }) => {
        copiedInto({ files, from, to, disposition }).forEach(([path, text]) => {
          files.set(path, text);
        });
        return { outcome: "ok", value: null };
      },
      listTree: ({ path }) => ({ outcome: "ok", value: listedUnder({ files, folder: path }) }),
      digestOf: ({ path }) => {
        const text = files.get(path);
        return text === undefined
          ? { outcome: "failed", error: { kind: "effect-failed", detail: `ENOENT ${path}` } }
          : { outcome: "ok", value: `digest of ${text}` };
      },
      realPathOf: ({ path }) =>
        [...files.keys()].some(
          (candidate) => placementOf({ path: candidate, folder: path }) === "inside",
        )
          ? { outcome: "ok", value: path }
          : { outcome: "failed", error: { kind: "effect-failed", detail: `ENOENT ${path}` } },
    },
  };
};

type RecordingBundler = {
  readonly bundler: BundlerPort;
  readonly requests: () => readonly BundleRequest[];
  readonly stagedWhenBundled: () => readonly string[];
};

const recordingBundler = (request: {
  readonly files: InMemoryFiles;
  readonly stage: string;
  readonly bundle: Result<Bundle, BundleFailure>;
}): RecordingBundler => {
  const recorded: { requests: readonly BundleRequest[]; staged: readonly string[] } = {
    requests: [],
    staged: [],
  };
  return {
    requests: () => recorded.requests,
    stagedWhenBundled: () => recorded.staged,
    bundler: {
      bundle: (bundleRequest) => {
        recorded.requests = [...recorded.requests, bundleRequest];
        recorded.staged = request.files.pathsUnder({ folder: request.stage });
        return Promise.resolve(request.bundle);
      },
    },
  };
};

const STAGE_SOURCE = "/tmp/hailstails-hone-package-stage-1/source";

const developmentManifestDeclaring = (request: { readonly dependencies: string }): string =>
  `{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": ${request.dependencies}, "peerDependencies": { "eslint": "^9.28.0 || ^10.0.0", "typescript": ">=4.8.4 <7.0.0" }, "peerDependenciesMeta": { "eslint": { "optional": true }, "typescript": { "optional": true } }, "devDependencies": { "esbuild": "0.25.12" } }`;

const DEVELOPMENT_MANIFEST = developmentManifestDeclaring({ dependencies: '{ "zod": "^4.4.3" }' });

const LOCK = `lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      levn:
        specifier: ^0.4.1
        version: 0.4.1
      zod:
        specifier: ^4.4.3
        version: 4.4.3
snapshots:
  zod@4.4.3: {}
`;

const SOURCE: Readonly<Record<string, string>> = {
  "/package/package.json": DEVELOPMENT_MANIFEST,
  "/package/tsconfig.json": '{ "extends": "./tsconfig.base.json" }',
  "/package/tsconfig.base.json": '{ "compilerOptions": { "strict": true } }',
  "/package/README.md": "# Hone\n\n[Rules](rules/CD-15/README.md)\n",
  "/package/LICENSE": "MIT No Attribution\n",
  "/package/pnpm-lock.yaml": LOCK,
  "/package/src/eslint-plugin.ts": "export default {};\n",
  "/package/src/namespace-plugin.ts": "export default {};\n",
  "/package/src/reused-eslint-rules.ts": "export default {};\n",
  "/package/src/reused-typescript-eslint-rules.ts": "export default {};\n",
  "/package/src/rule-set.ts": "export {};\n",
  "/package/src/testing.ts": "export const repoPathOf = 1;\n",
  "/package/src/walker.ts": "export const folderScope = 1;\n",
  "/package/src/hone.ts": "await run();\n",
  "/package/src/application/run/check/run-check.test.ts": "test\n",
  "/package/src/tests/helper.ts": "export const helper = 1;\n",
  "/package/src/infrastructure/engines/typescript-compiler/runner/runner.ts":
    "export const runner = {};\n",
  "/package/src/infrastructure/engines/typescript-compiler/CD-15/piece.json":
    '{ "version": 1, "clauses": [ { "clause": "loops", "settings": { "module": "loops.ts" } } ] }',
  "/package/src/infrastructure/engines/typescript-compiler/CD-15/loops.ts":
    "export const check = {};\n",
  "/package/src/infrastructure/disciplines-file/version-one-names.json":
    '{ "version": 1, "clauses": [], "recordKinds": {} }',
  "/package/rules/CD-15/discipline.json": '{ "version": 1 }\n',
  "/package/rules/CD-15/README.md": "# CD-15\n",
  "/package/docs/why-chain-contract.md": "# Why-chain contract\n",
};

const entryOutput = (request: {
  readonly source: string;
  readonly path: string;
  readonly text: string;
}): BundledOutput => ({
  path: request.path,
  text: request.text,
  entryPoint: request.source,
  inputs: [request.source],
  externalImports: ["node:fs"],
});

const CHUNK: BundledOutput = {
  path: "chunks/chunk-A.js",
  text: "export {};\n",
  entryPoint: undefined,
  inputs: ["src/domain/result.ts"],
  externalImports: ["typescript", "eslint/use-at-your-own-risk", "zod"],
};

const TOOL_COMMAND = entryOutput({
  source: "src/hone.ts",
  path: "src/hone.js",
  text: "#!/usr/bin/env node\nawait run();\n",
});

const API_WALKER = entryOutput({
  source: "src/walker.ts",
  path: "src/walker.js",
  text: "export const folderScope = 1;\n",
});

const API_ESLINT_PLUGIN = entryOutput({
  source: "src/eslint-plugin.ts",
  path: "src/eslint-plugin.js",
  text: "export default {};\n",
});

const API_NAMESPACE_PLUGIN = entryOutput({
  source: "src/namespace-plugin.ts",
  path: "src/namespace-plugin.js",
  text: "export default {};\n",
});

const API_REUSED_ESLINT_RULES = entryOutput({
  source: "src/reused-eslint-rules.ts",
  path: "src/reused-eslint-rules.js",
  text: "export default {};\n",
});

const API_REUSED_TYPESCRIPT_ESLINT_RULES = entryOutput({
  source: "src/reused-typescript-eslint-rules.ts",
  path: "src/reused-typescript-eslint-rules.js",
  text: "export default {};\n",
});

const API_RULE_SET = entryOutput({
  source: "src/rule-set.ts",
  path: "src/rule-set.js",
  text: "export {};\n",
});

const API_TESTING = entryOutput({
  source: "src/testing.ts",
  path: "src/testing.js",
  text: "export const repoPathOf = 1;\n",
});

const RUNNER = entryOutput({
  source: "src/infrastructure/engines/typescript-compiler/runner/runner.ts",
  path: "src/infrastructure/engines/typescript-compiler/runner/runner.js",
  text: "export const runner = {};\n",
});

const LOOPS = entryOutput({
  source: "src/infrastructure/engines/typescript-compiler/CD-15/loops.ts",
  path: "src/infrastructure/engines/typescript-compiler/CD-15/loops.js",
  text: "export const check = {};\n",
});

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

const bundlerReturning = (bundle: Result<Bundle, BundleFailure>): BundlerPort => ({
  bundle: vi.fn<BundlerPort["bundle"]>().mockResolvedValue(bundle),
});

const withOutputs = (outputs: readonly BundledOutput[]): BundlerPort =>
  bundlerReturning({ outcome: "ok", value: { ...BUNDLE, outputs } });

const builtWith = (request: {
  readonly source: Readonly<Record<string, string>>;
  readonly bundler: BundlerPort;
}) => {
  const files = inMemoryFiles({ initial: { ...request.source, "/out/stale.js": "stale\n" } });
  return {
    files,
    built: buildPackage({
      ports: {
        path: posixPath,
        fileText: files.fileText,
        scratch: files.scratch,
        bundler: request.bundler,
        declarations: emittingDeclarations({ declarations: ENTRY_DECLARATIONS }),
      },
      packageRoot: "/package",
      outputRoot: "/out",
    }),
  };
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

const NOTHING_WRITTEN = { "/out/stale.js": "stale\n" };

describe("buildPackage", () => {
  it("bundles the command, the public entries, the runners and the shipped piece modules from a stage holding only core's code and the rule data it imports, with each peer and each dependency external", async () => {
    const files = inMemoryFiles({ initial: SOURCE });
    const recording = recordingBundler({
      files,
      stage: STAGE_SOURCE,
      bundle: { outcome: "ok", value: BUNDLE },
    });

    await buildPackage({
      ports: {
        path: posixPath,
        fileText: files.fileText,
        scratch: files.scratch,
        bundler: recording.bundler,
        declarations: emittingDeclarations({ declarations: ENTRY_DECLARATIONS }),
      },
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({
      requests: recording.requests(),
      staged: recording.stagedWhenBundled(),
      left: files.pathsUnder({ folder: STAGE_SOURCE }),
    }).toEqual({
      requests: [
        {
          sourceRoot: STAGE_SOURCE,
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
      staged: [
        "package.json",
        "rules/CD-15/README.md",
        "rules/CD-15/discipline.json",
        "src/eslint-plugin.ts",
        "src/hone.ts",
        "src/infrastructure/disciplines-file/version-one-names.json",
        "src/infrastructure/engines/typescript-compiler/CD-15/loops.ts",
        "src/infrastructure/engines/typescript-compiler/CD-15/piece.json",
        "src/infrastructure/engines/typescript-compiler/runner/runner.ts",
        "src/namespace-plugin.ts",
        "src/reused-eslint-rules.ts",
        "src/reused-typescript-eslint-rules.ts",
        "src/rule-set.ts",
        "src/testing.ts",
        "src/walker.ts",
        "tsconfig.base.json",
        "tsconfig.json",
      ],
      left: [],
    });
  });

  it("replaces the output root with the bundle, the shipped documents and data, the built pieces and the published manifest, and no third-party notices", async () => {
    const { files, built } = builtWith({
      source: SOURCE,
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    const packaged = await built;

    expect({ packaged, written: files.pathsUnder({ folder: "/out" }) }).toEqual({
      packaged: { outcome: "ok", value: { outputRoot: "/out", files: SHIPPED_FILES } },
      written: SHIPPED_FILES,
    });
  });

  it("writes the published manifest naming every top-level entry and each dependency at its declared caret range, and the built piece naming its .js module", async () => {
    const { files, built } = builtWith({
      source: SOURCE,
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    await built;

    expect(files.texts()).toMatchObject({
      "/out/package.json": expect.stringContaining('"dependencies": {\n    "zod": "^4.4.3"\n  },'),
    });
    expect(files.texts()).toMatchObject({
      "/out/package.json": expect.stringContaining(
        '"files": [\n    "LICENSE",\n    "README.md",\n    "chunks",\n    "docs",\n    "rules",\n    "src"\n  ]',
      ),
      "/out/src/infrastructure/engines/typescript-compiler/CD-15/piece.json":
        expect.stringContaining('"module": "loops.js"'),
    });
  });

  it("ships the declarations the typed entries reach beside each entry's bundled module, and exports each entry under the types and default conditions", async () => {
    const { files, built } = builtWith({
      source: SOURCE,
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    await built;

    expect(files.texts()).toMatchObject({
      "/out/src/walker.d.ts": 'export type { Result } from "./domain/result.js";\n',
      "/out/src/walker.js": "export const folderScope = 1;\n",
      "/out/src/testing.d.ts": "export declare const repoPathOf: 1;\n",
      "/out/src/domain/result.d.ts": "export type Result = 1;\n",
      "/out/package.json": expect.stringContaining(
        '"./eslint-plugin": {\n      "types": "./src/eslint-plugin.d.ts",\n      "default": "./src/eslint-plugin.js"\n    },\n    "./namespace-plugin": {\n      "types": "./src/namespace-plugin.d.ts",\n      "default": "./src/namespace-plugin.js"\n    },\n    "./reused-rules/eslint": {\n      "types": "./src/reused-eslint-rules.d.ts",\n      "default": "./src/reused-eslint-rules.js"\n    },\n    "./reused-rules/typescript-eslint": {\n      "types": "./src/reused-typescript-eslint-rules.d.ts",\n      "default": "./src/reused-typescript-eslint-rules.js"\n    },\n    "./rule-set": {\n      "types": "./src/rule-set.d.ts",\n      "default": "./src/rule-set.js"\n    },\n    "./testing": {\n      "types": "./src/testing.d.ts",\n      "default": "./src/testing.js"\n    },\n    "./walker": {\n      "types": "./src/walker.d.ts",\n      "default": "./src/walker.js"\n    }',
      ),
    });
  });

  it("fails naming each output that imports a package declared neither as a peer nor as a dependency, writing nothing", async () => {
    const { files, built } = builtWith({
      source: SOURCE,
      bundler: withOutputs([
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
        { ...CHUNK, externalImports: ["levn", "typescript"] },
      ]),
    });

    expect({ result: await built, written: files.textsUnder({ folder: "/out" }) }).toEqual({
      result: {
        outcome: "failed",
        error:
          "FAIL: bundle: an output imports what is neither a node: builtin, a declared peer nor a declared dependency: chunks/chunk-A.js imports levn",
      },
      written: NOTHING_WRITTEN,
    });
  });

  it("fails naming an entry whose code was moved into a shared chunk, writing nothing", async () => {
    const { files, built } = builtWith({
      source: SOURCE,
      bundler: withOutputs([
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
      ]),
    });

    expect({ result: await built, written: files.textsUnder({ folder: "/out" }) }).toEqual({
      result: {
        outcome: "failed",
        error:
          "FAIL: bundle: an entry would not find the install root from its own module: src/infrastructure/engines/typescript-compiler/runner/runner.ts is not emitted with its own code at src/infrastructure/engines/typescript-compiler/runner/runner.js",
      },
      written: NOTHING_WRITTEN,
    });
  });

  it("fails naming a dependency published as a range wider than a caret, or from another floor than the version core's lock holds, before bundling, writing nothing", async () => {
    const bundler = bundlerReturning({ outcome: "ok", value: BUNDLE });
    const { files, built } = builtWith({
      source: {
        ...SOURCE,
        "/package/package.json": developmentManifestDeclaring({
          dependencies: '{ "zod": ">=4.4.3", "levn": "^0.4.0" }',
        }),
      },
      bundler,
    });

    expect({
      result: await built,
      written: files.textsUnder({ folder: "/out" }),
      bundled: vi.mocked(bundler.bundle).mock.calls,
    }).toEqual({
      result: {
        outcome: "failed",
        error:
          "FAIL: the published dependency ranges do not start at the versions pnpm-lock.yaml locks: zod is published as >=4.4.3, which is not a caret range of one release; levn is published as ^0.4.0, whose floor is not the locked 0.4.1",
      },
      written: NOTHING_WRITTEN,
      bundled: [],
    });
  });

  it("fails naming a dependency of core the lock does not hold, writing nothing", async () => {
    const { files, built } = builtWith({
      source: {
        ...SOURCE,
        "/package/package.json": developmentManifestDeclaring({
          dependencies: '{ "zod": "^4.4.3", "other": "^1.0.0" }',
        }),
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    expect({ result: await built, written: files.textsUnder({ folder: "/out" }) }).toEqual({
      result: {
        outcome: "failed",
        error:
          "FAIL: read /package/pnpm-lock.yaml: core depends on other, which the lock does not hold",
      },
      written: NOTHING_WRITTEN,
    });
  });

  it("fails naming each installed package whose code the bundle carries, writing nothing", async () => {
    const { files, built } = builtWith({
      source: SOURCE,
      bundler: bundlerReturning({
        outcome: "ok",
        value: { ...BUNDLE, packageRoots: ["node_modules/zod"] },
      }),
    });

    expect({ result: await built, written: files.textsUnder({ folder: "/out" }) }).toEqual({
      result: {
        outcome: "failed",
        error:
          "FAIL: bundle: an output carries an installed package's code, which the package imports by name instead: node_modules/zod is bundled into the package",
      },
      written: NOTHING_WRITTEN,
    });
  });

  it("fails naming a shipped page that names a Hone version or versioned tarball, writing nothing", async () => {
    const { files, built } = builtWith({
      source: {
        ...SOURCE,
        "/package/README.md": "# Hone\n\nInstall `hailstails-hone-0.0.1.tgz`, version 0.0.0.\n",
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    expect({ result: await built, written: files.textsUnder({ folder: "/out" }) }).toEqual({
      result: {
        outcome: "failed",
        error:
          "FAIL: a shipped page names a Hone version, which goes stale on the next release: README.md names hailstails-hone-0.0.1.tgz; README.md names 0.0.0",
      },
      written: NOTHING_WRITTEN,
    });
  });

  it("ships the changelog the release writes, though it names the version being built", async () => {
    const changelog = "# Changelog\n\n## 0.0.0\n\n### Fixes\n\n- read the right line (#1)\n";
    const { files, built } = builtWith({
      source: { ...SOURCE, "/package/CHANGELOG.md": changelog },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    expect({
      result: (await built).outcome,
      shipped: files.textsUnder({ folder: "/out" })["/out/CHANGELOG.md"],
    }).toEqual({
      result: "ok",
      shipped: changelog,
    });
  });

  it("still fails naming a guide page that names the version being built when the changelog ships beside it", async () => {
    const { built } = builtWith({
      source: {
        ...SOURCE,
        "/package/CHANGELOG.md": "# Changelog\n\n## 0.0.0\n",
        "/package/README.md": "# Hone\n\nVersion 0.0.0.\n",
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    expect(await built).toEqual({
      outcome: "failed",
      error:
        "FAIL: a shipped page names a Hone version, which goes stale on the next release: README.md names 0.0.0",
    });
  });

  it("fails naming a shipped page that links to a file the package does not ship, writing nothing", async () => {
    const { files, built } = builtWith({
      source: {
        ...SOURCE,
        "/package/README.md": "# Hone\n\n[Proof](tests/test-fixtures/walkthrough/)\n",
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    expect({ result: await built, written: files.textsUnder({ folder: "/out" }) }).toEqual({
      result: {
        outcome: "failed",
        error:
          "FAIL: a shipped page links to a file the package does not ship: README.md links to tests/test-fixtures/walkthrough",
      },
      written: NOTHING_WRITTEN,
    });
  });

  it("ships the catalogue pages rendered from the item files beside the items", async () => {
    const { files, built } = builtWith({
      source: {
        ...SOURCE,
        "/package/rules/principles/one-place-decides.md":
          "# One place decides\n\n```json\n{}\n```\n\n- **Must hold:** One decision, one unit.\n",
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    await built;

    expect(files.textsUnder({ folder: "/out/rules" })).toMatchObject({
      "/out/rules/principles.md":
        "# Principles\n\n## One place decides\n\n- **Must hold:** One decision, one unit.\n\n- **Rules under it:** none. The principle decides.\n",
    });
  });

  it("ships the checks page naming the engines whose piece declarations in the source run each check", async () => {
    const { files, built } = builtWith({
      source: {
        ...SOURCE,
        "/package/rules/principles/one-place-decides.md":
          "# One place decides\n\n```json\n{}\n```\n\n- **Must hold:** One decision, one unit.\n",
        "/package/rules/cases/does-one-job.md":
          '# Does one job\n\n```json\n{ "standing": "accepted", "owes": [{ "principle": "one-place-decides" }] }\n```\n',
        "/package/rules/typescript/symptoms/ambient-randomness.md":
          '# Ambient randomness\n\n```json\n{ "group": "World", "seen": "A call.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "principle": "one-place-decides" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }\n```\n',
        "/package/rules/typescript/symptoms/ambient-randomness/random-call.md":
          "# random-call\n\n```json\n{}\n```\n",
        "/package/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json":
          '{ "version": 2, "anchor": { "kind": "file" }, "settings": {} }',
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    await built;

    expect(files.textsUnder({ folder: "/out/rules" })).toMatchObject({
      "/out/rules/typescript/checks.md":
        "# Checks in TypeScript\n\n## Ambient randomness\n\n### random-call\n\n- **Engines:** `walker`\n",
    });
  });

  it("ships the checks page naming the forms a check's piece declaration in the source gives", async () => {
    const { files, built } = builtWith({
      source: {
        ...SOURCE,
        "/package/src/infrastructure/disciplines-file/version-one-names.json":
          '{ "version": 1, "clauses": [{ "clause": "CD-27#test-body-logic", "sight": "piece-forms", "checks": ["rebinding#test-body"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
        "/package/rules/principles/one-place-decides.md":
          "# One place decides\n\n```json\n{}\n```\n\n- **Must hold:** One decision, one unit.\n",
        "/package/rules/cases/does-one-job.md":
          '# Does one job\n\n```json\n{ "standing": "accepted", "owes": [{ "principle": "one-place-decides" }] }\n```\n',
        "/package/rules/typescript/symptoms/rebinding.md":
          '# Rebinding\n\n```json\n{ "group": "State", "seen": "A let.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "principle": "one-place-decides" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }\n```\n',
        "/package/rules/typescript/symptoms/rebinding/test-body.md":
          "# test-body\n\n```json\n{}\n```\n",
        "/package/src/infrastructure/engines/walker/rebinding/test-body/piece.json":
          '{ "version": 2, "anchor": { "kind": "file" }, "settings": {}, "forms": { "a-let": { "symptom": "rebinding", "check": "test-body" } } }',
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    await built;

    expect(files.textsUnder({ folder: "/out/rules" })).toEqual({
      "/out/rules/CD-15/README.md": "# CD-15\n",
      "/out/rules/CD-15/discipline.json": '{ "version": 1 }\n',
      "/out/rules/cases.md":
        "# Cases\n\n## One place decides\n\n| Case | Owes | What to do |\n|---|---|---|\n| Does one job | One place decides |  |\n",
      "/out/rules/cases/does-one-job.md":
        '# Does one job\n\n```json\n{ "standing": "accepted", "owes": [{ "principle": "one-place-decides" }] }\n```\n',
      "/out/rules/principles.md":
        "# Principles\n\n## One place decides\n\n- **Must hold:** One decision, one unit.\n\n- **Rules under it:** none. The principle decides.\n",
      "/out/rules/principles/one-place-decides.md":
        "# One place decides\n\n```json\n{}\n```\n\n- **Must hold:** One decision, one unit.\n",
      "/out/rules/rules.md": "# Rules\n",
      "/out/rules/typescript/recipes.md": "# Recipes for TypeScript\n",
      "/out/rules/typescript/symptoms.md":
        "# Symptoms in TypeScript\n\n## State\n\n### Rebinding\n\n- **Seen:** A let.\n- **May indicate:** Does one job → One place decides.\n- **Breach usually sits:** in the unit.\n- **Seen by:** syntax.\n- **Check today:** reuse.\n- **Checks:** [test-body](symptoms/rebinding/test-body.md).\n",
      "/out/rules/typescript/symptoms/rebinding.md":
        '# Rebinding\n\n```json\n{ "group": "State", "seen": "A let.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "principle": "one-place-decides" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }\n```\n',
      "/out/rules/typescript/symptoms/rebinding/test-body.md": "# test-body\n\n```json\n{}\n```\n",
      "/out/rules/typescript/checks.md":
        "# Checks in TypeScript\n\n## Rebinding\n\n### test-body\n\n- **Engines:** `walker`\n- **Forms:** `a-let`\n",
    });
  });

  it("fails naming a piece declaration the checks page cannot read, writing nothing", async () => {
    const { files, built } = builtWith({
      source: {
        ...SOURCE,
        "/package/rules/principles/one-place-decides.md":
          "# One place decides\n\n```json\n{}\n```\n\n- **Must hold:** One decision, one unit.\n",
        "/package/rules/cases/does-one-job.md":
          '# Does one job\n\n```json\n{ "standing": "accepted", "owes": [{ "principle": "one-place-decides" }] }\n```\n',
        "/package/rules/typescript/symptoms/ambient-randomness.md":
          '# Ambient randomness\n\n```json\n{ "group": "World", "seen": "A call.", "mayIndicate": [{ "case": "does-one-job", "points": [{ "principle": "one-place-decides" }] }], "breachUsuallySits": "in the unit", "seenBy": ["syntax"], "recipes": [], "correctUses": [] }\n```\n',
        "/package/rules/typescript/symptoms/ambient-randomness/random-call.md":
          "# random-call\n\n```json\n{}\n```\n",
        "/package/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json":
          '{ "version": 2, "settings": {} }',
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    expect({ result: await built, written: files.textsUnder({ folder: "/out" }) }).toMatchObject({
      result: {
        outcome: "failed",
        error: expect.stringContaining(
          "FAIL: render the catalogue pages: load failure: file-malformed /package/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json",
        ),
      },
      written: NOTHING_WRITTEN,
    });
  });

  it("fails naming a package root it cannot resolve, writing nothing", async () => {
    const files = inMemoryFiles({ initial: { ...SOURCE, "/out/stale.js": "stale\n" } });

    const built = await buildPackage({
      ports: {
        path: {
          ...posixPath,
          resolve: () => ({
            outcome: "failed",
            error: { kind: "working-directory-unusable", path: "/package" },
          }),
        },
        fileText: files.fileText,
        scratch: files.scratch,
        bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
        declarations: emittingDeclarations({ declarations: ENTRY_DECLARATIONS }),
      },
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ result: built, written: files.textsUnder({ folder: "/out" }) }).toEqual({
      result: { outcome: "failed", error: "FAIL: resolve the package root: /package" },
      written: NOTHING_WRITTEN,
    });
  });

  it("fails naming an item the catalogue pages cannot be rendered from, writing nothing", async () => {
    const { files, built } = builtWith({
      source: {
        ...SOURCE,
        "/package/rules/principles/one-place-decides.md": "# One place decides\n\nNo facts.\n",
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    expect({ result: await built, written: files.textsUnder({ folder: "/out" }) }).toEqual({
      result: {
        outcome: "failed",
        error:
          "FAIL: render the catalogue pages: rules/principles/one-place-decides.md holds no fenced json block of facts",
      },
      written: NOTHING_WRITTEN,
    });
  });

  it("fails with the bundler's detail, writing nothing and leaving no stage behind", async () => {
    const { files, built } = builtWith({
      source: SOURCE,
      bundler: bundlerReturning({
        outcome: "failed",
        error: { kind: "bundle-failed", detail: 'Could not resolve "x"' },
      }),
    });

    expect({
      result: await built,
      written: files.textsUnder({ folder: "/out" }),
      staged: files.pathsUnder({ folder: STAGE_SOURCE }),
    }).toEqual({
      result: { outcome: "failed", error: 'FAIL: bundle: Could not resolve "x"' },
      written: NOTHING_WRITTEN,
      staged: [],
    });
  });

  it("fails naming a shipped piece.json that is not JSON", async () => {
    const { built } = builtWith({
      source: {
        ...SOURCE,
        "/package/src/infrastructure/engines/typescript-compiler/CD-15/piece.json": "{ clauses",
      },
      bundler: bundlerReturning({ outcome: "ok", value: BUNDLE }),
    });

    expect(await built).toMatchObject({
      outcome: "failed",
      error: expect.stringContaining(
        "FAIL: plan src/infrastructure/engines/typescript-compiler/CD-15/piece.json:",
      ),
    });
  });
});

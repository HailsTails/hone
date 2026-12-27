import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { textsDisk } from "../pieces/walker-disk.ts";
import type { WalkerDisk } from "../pieces/walker-piece.ts";
import { createTsconfigReader, readModuleFile, readResolvedModule } from "./typescript-config.ts";
import type { SyntaxApi } from "./typescript-parse.ts";
import { defaultTypeScriptPeers, loadParsePort } from "./typescript-toolchain.ts";

const loaded = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

describe("createTsconfigReader", () => {
  it("reads a tsconfig's options, files, bases and references from the disk, listing no folder", () => {
    assert(loaded.outcome === "ok");
    const config = createRepoPath("tsconfig.json");
    assert(config.outcome === "ok");
    const extending =
      '{ "extends": "./tsconfig.base.json", "compilerOptions": { "noImplicitOverride": true, "useUnknownInCatchVariables": false }, "files": ["src/a.ts"], "references": [{ "path": "./packages/a" }, { "path": "./packages/gone" }] }';
    const reader = createTsconfigReader({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({
        root: "/repository",
        texts: {
          "tsconfig.json": extending,
          "tsconfig.base.json": '{ "compilerOptions": { "strict": true } }',
          "src/a.ts": "",
          "packages/a/tsconfig.json": "{}",
        },
      }),
    });

    const tsconfig = reader.readTsconfig({ config: config.value, listing: "none" });

    expect(tsconfig).toEqual({
      options: {
        configFilePath: "/repository/tsconfig.json",
        noImplicitOverride: true,
        strict: true,
        useUnknownInCatchVariables: false,
      },
      strictFamily: { strict: "on", useUnknownInCatchVariables: "off" },
      fileNames: ["/repository/src/a.ts"],
      wildcardFolders: [],
      listedIncludes: [],
      errors: [],
      bases: ["/repository/tsconfig.base.json"],
      references: [
        { kind: "repository", file: "packages/a/tsconfig.json" },
        { kind: "missing", path: "packages/gone/tsconfig.json" },
      ],
    });
  });

  it("records the includes TypeScript asks to list, and lists nothing", () => {
    assert(loaded.outcome === "ok");
    const config = createRepoPath("tsconfig.json");
    assert(config.outcome === "ok");
    const reader = createTsconfigReader({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({
        root: "/repository",
        texts: { "tsconfig.json": '{ "include": ["src"] }' },
      }),
    });

    const tsconfig = reader.readTsconfig({ config: config.value, listing: "recorded" });

    expect(tsconfig).toEqual({
      options: { configFilePath: "/repository/tsconfig.json" },
      strictFamily: { strict: "on", useUnknownInCatchVariables: "on" },
      fileNames: [],
      wildcardFolders: ["/repository/src"],
      listedIncludes: ["src"],
      errors: [
        {
          category: 1,
          code: 18003,
          file: undefined,
          length: undefined,
          messageText:
            "No inputs were found in config file '/repository/tsconfig.json'. Specified 'include' paths were '[\"src\"]' and 'exclude' paths were '[]'.",
          reportsDeprecated: undefined,
          reportsUnnecessary: undefined,
          start: undefined,
        },
      ],
      bases: [],
      references: [],
    });
  });

  it("reads strict as off where a tsconfig turns it off", () => {
    assert(loaded.outcome === "ok");
    const config = createRepoPath("tsconfig.json");
    assert(config.outcome === "ok");
    const reader = createTsconfigReader({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({
        root: "/repository",
        texts: { "tsconfig.json": '{ "compilerOptions": { "strict": false } }' },
      }),
    });

    const { strictFamily } = reader.readTsconfig({ config: config.value, listing: "none" });

    expect(strictFamily).toEqual({ strict: "off", useUnknownInCatchVariables: "off" });
  });

  it("lists an include's folder from the disk only for the disk listing", () => {
    assert(loaded.outcome === "ok");
    const config = createRepoPath("tsconfig.json");
    assert(config.outcome === "ok");
    const realTypeScript = loaded.value.syntaxApi;
    const readDirectory = vi
      .fn<SyntaxApi["sys"]["readDirectory"]>()
      .mockReturnValue(["/repository/src/a.ts"]);
    const reader = createTsconfigReader({
      syntaxApi: { ...realTypeScript, sys: { ...realTypeScript.sys, readDirectory } },
      disk: textsDisk({
        root: "/repository",
        texts: { "tsconfig.json": '{ "include": ["src"] }', "src/a.ts": "" },
      }),
    });

    const listings = [
      reader.readTsconfig({ config: config.value, listing: "disk" }).fileNames,
      reader.readTsconfig({ config: config.value, listing: "none" }).fileNames,
    ];

    expect(listings).toEqual([["/repository/src/a.ts"], []]);
    expect(readDirectory).toHaveBeenCalledOnce();
  });

  it("reads a tsconfig's text once for every listing", () => {
    assert(loaded.outcome === "ok");
    const config = createRepoPath("tsconfig.json");
    assert(config.outcome === "ok");
    const emptyTsconfig = "{}";
    const texts = textsDisk({ root: "/repository", texts: { "tsconfig.json": emptyTsconfig } });
    const readText = vi
      .fn<WalkerDisk["readText"]>()
      .mockReturnValue({ outcome: "ok", value: emptyTsconfig });
    const reader = createTsconfigReader({
      syntaxApi: loaded.value.syntaxApi,
      disk: { ...texts, readText },
    });

    const listings = [
      reader.readTsconfig({ config: config.value, listing: "none" }).fileNames,
      reader.readTsconfig({ config: config.value, listing: "recorded" }).fileNames,
    ];

    expect(listings).toEqual([[], []]);
    expect(readText).toHaveBeenCalledExactlyOnceWith({ path: "/repository/tsconfig.json" });
  });

  it("reads a tsconfig's own JSON as written", () => {
    assert(loaded.outcome === "ok");
    const aliased = '{ "compilerOptions": { "baseUrl": ".", "paths": { "@app/*": ["src/*"] } } }';
    const reader = createTsconfigReader({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({ root: "/repository", texts: { "tsconfig.json": aliased } }),
    });

    const json = reader.readTsconfigJson({ path: "/repository/tsconfig.json" });

    expect(json).toEqual({ compilerOptions: { baseUrl: ".", paths: { "@app/*": ["src/*"] } } });
  });
});

describe("readModuleFile", () => {
  it.each([
    {
      name: "an alias to a repository file",
      specifier: "@app/b",
      resolved: "src/b.ts",
    },
    {
      name: "a package under node_modules",
      specifier: "lib",
      resolved: "node_modules/lib/index.d.ts",
    },
    {
      name: "an alias into node_modules",
      specifier: "@vendor/index",
      resolved: "node_modules/lib/index.d.ts",
    },
    { name: "a specifier nothing resolves", specifier: "@app/gone", resolved: undefined },
  ])("resolves $name", ({ specifier, resolved }) => {
    assert(loaded.outcome === "ok");
    const from = createRepoPath("src/a.ts");
    assert(from.outcome === "ok");
    const disk = textsDisk({
      root: "/repository",
      texts: {
        "src/a.ts": "",
        "src/b.ts": "",
        "node_modules/lib/package.json": '{ "name": "lib", "types": "index.d.ts" }',
        "node_modules/lib/index.d.ts": "",
      },
    });

    const file = readModuleFile({
      syntaxApi: loaded.value.syntaxApi,
      disk,
      specifier,
      from: from.value,
      options: {
        baseUrl: "/repository",
        paths: { "@app/*": ["src/*"], "@vendor/*": ["node_modules/lib/*"] },
      },
    });

    expect(file).toBe(resolved);
  });
  it("gives an alias to a file outside the repository root no repository file", () => {
    assert(loaded.outcome === "ok");
    const from = createRepoPath("src/a.ts");
    assert(from.outcome === "ok");
    const holding = textsDisk({
      root: "/workspace",
      texts: { "repository/src/a.ts": "", "shared-libraries/b.ts": "" },
    });

    const file = readModuleFile({
      syntaxApi: loaded.value.syntaxApi,
      disk: { ...holding, root: "/workspace/repository" },
      specifier: "@shared/b",
      from: from.value,
      options: {
        baseUrl: "/workspace/repository",
        paths: { "@shared/*": ["../shared-libraries/*"] },
      },
    });

    expect(file).toBeUndefined();
  });

  it("gives an alias its file in a repository checked out below a node_modules folder", () => {
    assert(loaded.outcome === "ok");
    const from = createRepoPath("src/a.ts");
    assert(from.outcome === "ok");

    const file = readModuleFile({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({
        root: "/work/node_modules/repository",
        texts: { "src/a.ts": "", "src/b.ts": "" },
      }),
      specifier: "@app/b",
      from: from.value,
      options: {
        baseUrl: "/work/node_modules/repository",
        paths: { "@app/*": ["src/*"] },
      },
    });

    expect(file).toBe("src/b.ts");
  });
});

describe("readResolvedModule", () => {
  it.each([
    {
      name: "a static import in an ES module",
      usage: "file",
      type: "module",
      file: "node_modules/lib/esm.d.ts",
    },
    {
      name: "a static import in a CommonJS module",
      usage: "file",
      type: "commonjs",
      file: "node_modules/lib/cjs.d.ts",
    },
    {
      name: "a require in an ES module",
      usage: "require",
      type: "module",
      file: "node_modules/lib/cjs.d.ts",
    },
    {
      name: "a dynamic import in a CommonJS module",
      usage: "import",
      type: "commonjs",
      file: "node_modules/lib/esm.d.ts",
    },
  ] as const)("resolves $name in its own mode", ({ usage, type, file: expected }) => {
    assert(loaded.outcome === "ok");
    const from = createRepoPath("src/a.ts");
    assert(from.outcome === "ok");
    const disk = textsDisk({
      root: "/repository",
      texts: {
        "package.json": `{ "type": "${type}" }`,
        "src/a.ts": "",
        "node_modules/lib/package.json":
          '{ "name": "lib", "exports": { ".": { "import": "./esm.d.ts", "require": "./cjs.d.ts" } } }',
        "node_modules/lib/esm.d.ts": "",
        "node_modules/lib/cjs.d.ts": "",
      },
    });

    const resolved = readResolvedModule({
      syntaxApi: loaded.value.syntaxApi,
      disk,
      specifier: "lib",
      from: from.value,
      options: { module: loaded.value.syntaxApi.ModuleKind.NodeNext },
      usage,
    });

    expect(resolved).toEqual({ resolved: "file", file: expected });
  });

  it("gives an alias to a file outside the repository root as outside", () => {
    assert(loaded.outcome === "ok");
    const from = createRepoPath("src/a.ts");
    assert(from.outcome === "ok");
    const holding = textsDisk({
      root: "/workspace",
      texts: { "repository/src/a.ts": "", "shared-libraries/b.ts": "" },
    });

    const resolved = readResolvedModule({
      syntaxApi: loaded.value.syntaxApi,
      disk: { ...holding, root: "/workspace/repository" },
      specifier: "@shared/b",
      from: from.value,
      options: {
        baseUrl: "/workspace/repository",
        paths: { "@shared/*": ["../shared-libraries/*"] },
      },
      usage: "file",
    });

    expect(resolved).toEqual({ resolved: "outside" });
  });

  it("follows a linked package to its real file, where the module files of own-modules keep the link", () => {
    assert(loaded.outcome === "ok");
    const from = createRepoPath("src/a.ts");
    assert(from.outcome === "ok");
    const disk = textsDisk({
      root: "/repository",
      texts: {
        "src/a.ts": "",
        "packages/core/package.json": '{ "name": "core", "types": "index.d.ts" }',
        "packages/core/index.d.ts": "",
      },
      links: { "node_modules/core": "packages/core" },
    });
    const request = {
      syntaxApi: loaded.value.syntaxApi,
      disk,
      specifier: "core",
      from: from.value,
      options: {},
    };

    const resolved = readResolvedModule({ ...request, usage: "file" });
    const moduleFile = readModuleFile(request);

    expect(resolved).toEqual({ resolved: "file", file: "packages/core/index.d.ts" });
    expect(moduleFile).toBe("node_modules/core/index.d.ts");
  });

  it("places a file through an alias when real paths come back with Windows separators", () => {
    assert(loaded.outcome === "ok");
    const from = createRepoPath("src/a.ts");
    assert(from.outcome === "ok");
    const disk = textsDisk({ root: "/repository", texts: { "src/a.ts": "", "src/b.ts": "" } });
    const readRealPath = vi
      .fn<WalkerDisk["readRealPath"]>()
      .mockReturnValueOnce("C:\\repository")
      .mockReturnValueOnce("C:\\repository\\src\\b.ts");

    const resolved = readResolvedModule({
      syntaxApi: loaded.value.syntaxApi,
      disk: { ...disk, readRealPath },
      specifier: "@app/b",
      from: from.value,
      options: { baseUrl: "/repository", paths: { "@app/*": ["src/*"] } },
      usage: "file",
    });

    expect(resolved).toEqual({ resolved: "file", file: "src/b.ts" });
  });

  it("places a file in a repository reached through a linked root", () => {
    assert(loaded.outcome === "ok");
    const from = createRepoPath("src/a.ts");
    assert(from.outcome === "ok");
    const work = textsDisk({
      root: "/work",
      texts: { "real/src/a.ts": "", "real/src/b.ts": "" },
      links: { link: "real" },
    });

    const resolved = readResolvedModule({
      syntaxApi: loaded.value.syntaxApi,
      disk: { ...work, root: "/work/link" },
      specifier: "@app/b",
      from: from.value,
      options: { baseUrl: "/work/link", paths: { "@app/*": ["src/*"] } },
      usage: "file",
    });

    expect(resolved).toEqual({ resolved: "file", file: "src/b.ts" });
  });
});

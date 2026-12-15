import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { textsDisk } from "../pieces/walker-disk.ts";
import type { WalkerDisk } from "../pieces/walker-piece.ts";
import { createTsconfigReader, resolveOwnModule } from "./typescript-config.ts";
import { defaultTypeScriptPeers, loadParsePort } from "./typescript-toolchain.ts";

const loaded = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const EXTENDING_TSCONFIG =
  '{ "extends": "./tsconfig.base.json", "compilerOptions": { "noImplicitOverride": true }, "files": ["src/a.ts"], "references": [{ "path": "./packages/a" }, { "path": "./packages/gone" }] }';

const ALIASED_TSCONFIG =
  '{ "compilerOptions": { "baseUrl": ".", "paths": { "@app/*": ["src/*"] } } }';

describe("createTsconfigReader", () => {
  it("reads a tsconfig's options, files, bases and references from the disk, listing no folder", () => {
    assert(loaded.outcome === "ok");
    const config = createRepoPath("tsconfig.json");
    assert(config.outcome === "ok");
    const reader = createTsconfigReader({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({
        root: "/repository",
        texts: {
          "tsconfig.json": EXTENDING_TSCONFIG,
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
      },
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

  it("reads a tsconfig's text once for every listing", () => {
    assert(loaded.outcome === "ok");
    const config = createRepoPath("tsconfig.json");
    assert(config.outcome === "ok");
    const texts = textsDisk({ root: "/repository", texts: { "tsconfig.json": "{}" } });
    const readText = vi
      .fn<WalkerDisk["readText"]>()
      .mockReturnValue({ outcome: "ok", value: "{}" });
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
    const reader = createTsconfigReader({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({ root: "/repository", texts: { "tsconfig.json": ALIASED_TSCONFIG } }),
    });

    const json = reader.readTsconfigJson({ path: "/repository/tsconfig.json" });

    expect(json).toEqual({ compilerOptions: { baseUrl: ".", paths: { "@app/*": ["src/*"] } } });
  });
});

describe("resolveOwnModule", () => {
  it.each([
    {
      name: "an alias to a repository file",
      specifier: "@app/b",
      resolved: { kind: "repository", file: "src/b.ts" },
    },
    { name: "a package under node_modules", specifier: "lib", resolved: { kind: "outside" } },
    { name: "a specifier nothing resolves", specifier: "@app/gone", resolved: { kind: "outside" } },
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

    const resolution = resolveOwnModule({
      syntaxApi: loaded.value.syntaxApi,
      disk,
      specifier,
      from: from.value,
      options: { baseUrl: "/repository", paths: { "@app/*": ["src/*"] } },
    });

    expect(resolution).toEqual(resolved);
  });
});

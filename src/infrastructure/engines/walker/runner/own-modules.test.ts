import { assert, describe, expect, it, vi } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../../../domain/settings/test-files.ts";
import { createModuleOriginReader } from "./own-modules.ts";
import { textsDisk } from "./pieces/walker-disk.ts";
import type { WalkerDisk, WalkerRepository } from "./pieces/walker-piece.ts";
import type { SyntaxApi } from "./toolchain/typescript-parse.ts";
import { defaultTypeScriptPeers, loadParsePort } from "./toolchain/typescript-toolchain.ts";

const ORIGIN_ROWS = [
  {
    name: "a relative module",
    files: [],
    texts: {},
    file: "src/a.test.ts",
    specifier: "./paths.ts",
    origin: "own",
  },
  {
    name: "a # subpath import",
    files: [],
    texts: {},
    file: "src/a.test.ts",
    specifier: "#src/paths.ts",
    origin: "own",
  },
  {
    name: "a package some package.json names",
    files: ["package.json", "packages/paths/package.json"],
    texts: {
      "package.json": '{ "name": "app" }',
      "packages/paths/package.json": '{ "name": "@app/paths" }',
    },
    file: "src/a.test.ts",
    specifier: "@app/paths",
    origin: "own",
  },
  {
    name: "a subpath of a package some package.json names",
    files: ["packages/paths/package.json"],
    texts: { "packages/paths/package.json": '{ "name": "@app/paths" }' },
    file: "src/a.test.ts",
    specifier: "@app/paths/posix",
    origin: "own",
  },
  {
    name: "the last package name across a manifest comment",
    files: ["package.json"],
    texts: { "package.json": '{ "name": "old", /* current */ "name": "app" }' },
    file: "src/a.test.ts",
    specifier: "app/client",
    origin: "own",
  },
  {
    name: "a package that only starts with an own package's name",
    files: ["packages/paths/package.json"],
    texts: { "packages/paths/package.json": '{ "name": "@app/paths" }' },
    file: "src/a.test.ts",
    specifier: "@app/paths-extra",
    origin: "outside",
  },
  {
    name: "a package named only by a package.json in node_modules",
    files: ["node_modules/react/package.json"],
    texts: { "node_modules/react/package.json": '{ "name": "react" }' },
    file: "src/a.test.ts",
    specifier: "react",
    origin: "outside",
  },
  {
    name: "a package named only by a package.json in a dist folder",
    files: ["packages/paths/dist/package.json"],
    texts: { "packages/paths/dist/package.json": '{ "name": "@app/paths-dist" }' },
    file: "src/a.test.ts",
    specifier: "@app/paths-dist",
    origin: "outside",
  },
  {
    name: "a package named by a package.json without a name",
    files: ["package.json"],
    texts: { "package.json": '{ "private": true }' },
    file: "src/a.test.ts",
    specifier: "app",
    origin: "outside",
  },
  {
    name: "a package named by a package.json that does not parse",
    files: ["package.json"],
    texts: { "package.json": "{ name" },
    file: "src/a.test.ts",
    specifier: "app",
    origin: "outside",
  },
  {
    name: "a node: module",
    files: [],
    texts: {},
    file: "src/a.test.ts",
    specifier: "node:path",
    origin: "outside",
  },
  {
    name: "a wildcard alias into the repository",
    files: ["tsconfig.json", "src/paths.ts"],
    texts: {
      "tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "src/paths.ts": "",
    },
    file: "src/a.test.ts",
    specifier: "@/paths",
    origin: "own",
  },
  {
    name: "an exact alias into the repository under a baseUrl",
    files: ["tsconfig.json", "src/paths.ts"],
    texts: {
      "tsconfig.json":
        '{ "compilerOptions": { "baseUrl": "src", "paths": { "paths": ["paths.ts"] } } }',
      "src/paths.ts": "",
    },
    file: "src/a.test.ts",
    specifier: "paths",
    origin: "own",
  },
  {
    name: "a module a baseUrl alone reaches in the repository",
    files: ["tsconfig.json", "src/paths.ts"],
    texts: {
      "tsconfig.json": '{ "compilerOptions": { "baseUrl": "." } }',
      "src/paths.ts": "",
    },
    file: "src/a.test.ts",
    specifier: "src/paths",
    origin: "own",
  },
  {
    name: "an alias declared in a config the governing config extends",
    files: ["tsconfig.json", "tsconfig.base.json", "src/paths.ts"],
    texts: {
      "tsconfig.json": '{ "extends": "./tsconfig.base.json" }',
      "tsconfig.base.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "src/paths.ts": "",
    },
    file: "src/a.test.ts",
    specifier: "@/paths",
    origin: "own",
  },
  {
    name: "an alias in the nearest tsconfig.json above the test file",
    files: ["tsconfig.json", "packages/web/tsconfig.json", "packages/web/src/paths.ts"],
    texts: {
      "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
      "packages/web/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "packages/web/src/paths.ts": "",
    },
    file: "packages/web/src/a.test.ts",
    specifier: "@/paths",
    origin: "own",
  },
  {
    name: "an alias only another folder's tsconfig.json declares",
    files: ["tsconfig.json", "packages/web/tsconfig.json", "packages/web/src/paths.ts"],
    texts: {
      "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
      "packages/web/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "packages/web/src/paths.ts": "",
    },
    file: "packages/api/src/a.test.ts",
    specifier: "@/paths",
    origin: "outside",
  },
  {
    name: "an alias in a tsconfig.json under a generated folder",
    files: ["dist/tsconfig.json", "dist/src/paths.ts"],
    texts: {
      "dist/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "dist/src/paths.ts": "",
    },
    file: "dist/src/a.test.ts",
    specifier: "@/paths",
    origin: "outside",
  },
  {
    name: "an alias into node_modules",
    files: ["tsconfig.json", "node_modules/vendor/index.ts"],
    texts: {
      "tsconfig.json":
        '{ "compilerOptions": { "paths": { "vendor": ["./node_modules/vendor/index.ts"] } } }',
      "node_modules/vendor/index.ts": "",
    },
    file: "src/a.test.ts",
    specifier: "vendor",
    origin: "outside",
  },
  {
    name: "an alias whose target does not exist",
    files: ["tsconfig.json"],
    texts: { "tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }' },
    file: "src/a.test.ts",
    specifier: "@/paths",
    origin: "outside",
  },
  {
    name: "a bare specifier under a config without paths or baseUrl",
    files: ["tsconfig.json", "src/paths.ts"],
    texts: { "tsconfig.json": '{ "compilerOptions": { "strict": true } }', "src/paths.ts": "" },
    file: "src/a.test.ts",
    specifier: "src/paths",
    origin: "outside",
  },
  {
    name: "a bare specifier with no tsconfig.json above the test file",
    files: ["src/paths.ts"],
    texts: { "src/paths.ts": "" },
    file: "src/a.test.ts",
    specifier: "src/paths",
    origin: "outside",
  },
] as const satisfies readonly {
  readonly name: string;
  readonly files: readonly string[];
  readonly texts: Readonly<Record<string, string>>;
  readonly file: string;
  readonly specifier: string;
  readonly origin: "own" | "outside";
}[];

describe("createModuleOriginReader", () => {
  it.each(ORIGIN_ROWS)(
    "places $name as $origin",
    async ({ files, texts, file, specifier, origin }) => {
      const tracked = everyOk({ entries: files, resolve: (text) => createRepoPath(text) });
      assert(tracked.outcome === "ok");
      const testFile = createRepoPath(file);
      assert(testFile.outcome === "ok");
      const loaded = await loadParsePort({
        peers: defaultTypeScriptPeers({
          installRoot: `${import.meta.dirname}/../../../../../..`,
          installForm: "source",
        }),
      });
      assert(loaded.outcome === "ok");
      const readModuleOrigin = createModuleOriginReader({
        repository: {
          files: tracked.value,
          readPresence: vi.fn().mockReturnValue("present"),
          disk: textsDisk({ root: "/repo", texts }),
          testFiles: DEFAULT_TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: {
          ...loaded.value.syntaxApi,
          sys: {
            ...loaded.value.syntaxApi.sys,
            readDirectory: vi.fn<SyntaxApi["sys"]["readDirectory"]>().mockReturnValue([]),
          },
        },
      });

      const read = readModuleOrigin({ file: testFile.value, specifier });

      expect(read).toBe(origin);
    },
  );

  it.each([
    {
      name: "a repository whose configs declare neither paths nor baseUrl",
      texts: {
        "tsconfig.json": '{ "extends": "./tsconfig.base.json", "include": ["src"] }',
        "tsconfig.base.json": '{ "compilerOptions": { "strict": true } }',
      },
      listed: 0,
    },
    {
      name: "a repository whose base config declares baseUrl",
      texts: {
        "tsconfig.json": '{ "extends": "./tsconfig.base.json", "include": ["src"] }',
        "tsconfig.base.json": '{ "compilerOptions": { "baseUrl": "." } }',
      },
      listed: 1,
    },
  ])(
    "lists the governing config's files for a bare specifier only in $name",
    async ({ texts, listed }) => {
      const tsconfigPath = createRepoPath("tsconfig.json");
      assert(tsconfigPath.outcome === "ok");
      const basePath = createRepoPath("tsconfig.base.json");
      assert(basePath.outcome === "ok");
      const aTest = createRepoPath("src/a.test.ts");
      assert(aTest.outcome === "ok");
      const loaded = await loadParsePort({
        peers: defaultTypeScriptPeers({
          installRoot: `${import.meta.dirname}/../../../../../..`,
          installForm: "source",
        }),
      });
      assert(loaded.outcome === "ok");
      const readDirectory = vi
        .fn<SyntaxApi["sys"]["readDirectory"]>()
        .mockReturnValue(["/repo/src/a.test.ts"]);
      const readModuleOrigin = createModuleOriginReader({
        repository: {
          files: [tsconfigPath.value, basePath.value],
          readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
          disk: textsDisk({ root: "/repo", texts }),
          testFiles: DEFAULT_TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: {
          ...loaded.value.syntaxApi,
          sys: { ...loaded.value.syntaxApi.sys, readDirectory },
        },
      });

      const origin = readModuleOrigin({ file: aTest.value, specifier: "vitest" });

      expect({ origin, listed: readDirectory.mock.calls.length }).toEqual({
        origin: "outside",
        listed,
      });
    },
  );

  it("reads no tsconfig for a test file whose specifiers are all relative", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const tsconfigText = '{ "compilerOptions": { "baseUrl": "." } }';
    const disk = textsDisk({ root: "/repo", texts: { "tsconfig.json": tsconfigText } });
    const readText = vi
      .fn<WalkerDisk["readText"]>()
      .mockReturnValue({ outcome: "ok", value: tsconfigText });
    const readModuleOrigin = createModuleOriginReader({
      repository: {
        files: [tsconfigPath.value],
        readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
        disk: { ...disk, readText },
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: loaded.value.syntaxApi,
    });

    const origin = readModuleOrigin({ file: aTest.value, specifier: "./paths.ts" });

    expect({ origin, read: readText.mock.calls }).toEqual({ origin: "own", read: [] });
  });

  it("places an alias whose target is outside the repository as outside", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const work = textsDisk({
      root: "/work",
      texts: {
        "repo/tsconfig.json":
          '{ "compilerOptions": { "paths": { "shared": ["../shared/index.ts"] } } }',
        "shared/index.ts": "",
      },
    });
    const readModuleOrigin = createModuleOriginReader({
      repository: {
        files: [tsconfigPath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: { ...work, root: "/work/repo" },
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: {
        ...loaded.value.syntaxApi,
        sys: {
          ...loaded.value.syntaxApi.sys,
          readDirectory: vi.fn<SyntaxApi["sys"]["readDirectory"]>().mockReturnValue([]),
        },
      },
    });

    const read = readModuleOrigin({ file: aTest.value, specifier: "shared" });

    expect(read).toBe("outside");
  });

  it("places the same alias by the tsconfig.json that governs each test file", async () => {
    const paths = {
      webTsconfig: "web/tsconfig.json",
      webOwn: "web/own.ts",
      apiTsconfig: "api/tsconfig.json",
      webTest: "web/a.test.ts",
      apiTest: "api/a.test.ts",
    };
    assert(areRepoPaths(paths));
    const { webTsconfig, webOwn, apiTsconfig, webTest, apiTest } = paths;
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const readModuleOrigin = createModuleOriginReader({
      repository: {
        files: [webTsconfig, webOwn, apiTsconfig],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: textsDisk({
          root: "/repo",
          texts: {
            "web/tsconfig.json": '{ "compilerOptions": { "paths": { "shared": ["./own.ts"] } } }',
            "web/own.ts": "",
            "api/tsconfig.json":
              '{ "compilerOptions": { "paths": { "shared": ["../node_modules/vendor/index.ts"] } } }',
            "node_modules/vendor/index.ts": "",
          },
        }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: {
        ...loaded.value.syntaxApi,
        sys: {
          ...loaded.value.syntaxApi.sys,
          readDirectory: vi.fn<SyntaxApi["sys"]["readDirectory"]>().mockReturnValue([]),
        },
      },
    });

    const web = readModuleOrigin({ file: webTest, specifier: "shared" });
    const api = readModuleOrigin({ file: apiTest, specifier: "shared" });

    expect({ web, api }).toEqual({ web: "own", api: "outside" });
  });

  it("reads each tsconfig.json once for every test file it governs", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const srcPaths = createRepoPath("src/paths.ts");
    assert(srcPaths.outcome === "ok");
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
    const bTest = createRepoPath("src/b.test.ts");
    assert(bTest.outcome === "ok");
    const cTest = createRepoPath("src/c.test.ts");
    assert(cTest.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const disk = textsDisk({
      root: "/repo",
      texts: {
        "tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
        "src/paths.ts": "",
      },
    });
    const readText = vi
      .fn<WalkerDisk["readText"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      })
      .mockReturnValue({ outcome: "failed", error: { detail: "not read in this test" } });
    const readModuleOrigin = createModuleOriginReader({
      repository: {
        files: [tsconfigPath.value, srcPaths.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: { ...disk, readText },
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: {
        ...loaded.value.syntaxApi,
        sys: {
          ...loaded.value.syntaxApi.sys,
          readDirectory: vi.fn<SyntaxApi["sys"]["readDirectory"]>().mockReturnValue([]),
        },
      },
    });

    const first = readModuleOrigin({ file: aTest.value, specifier: "@/paths" });
    const again = readModuleOrigin({ file: bTest.value, specifier: "@/paths" });
    const missing = readModuleOrigin({ file: cTest.value, specifier: "@/other" });

    expect({ first, again, missing }).toEqual({ first: "own", again: "own", missing: "outside" });
    expect(readText.mock.calls).toEqual([[{ path: "/repo/tsconfig.json" }]]);
  });

  it("reads an alias from the referenced config that holds the test file, as in a Vite solution", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const srcPaths = createRepoPath("src/paths.ts");
    assert(srcPaths.outcome === "ok");
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
    const e2eATest = createRepoPath("e2e/a.test.ts");
    assert(e2eATest.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const realTypeScript = loaded.value.syntaxApi;
    const readDirectory = vi
      .fn<SyntaxApi["sys"]["readDirectory"]>()
      .mockReturnValueOnce(["/repo/src/a.test.ts", "/repo/src/paths.ts"]);
    const readModuleOrigin = createModuleOriginReader({
      repository: {
        files: [tsconfigPath.value, tsconfigApp.value, srcPaths.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: textsDisk({
          root: "/repo",
          texts: {
            "tsconfig.json": '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }',
            "tsconfig.app.json":
              '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } }, "include": ["src"] }',
            "src/paths.ts": "",
          },
        }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: { ...realTypeScript, sys: { ...realTypeScript.sys, readDirectory } },
    });

    const inside = readModuleOrigin({ file: aTest.value, specifier: "@/paths" });

    const outside = readModuleOrigin({ file: e2eATest.value, specifier: "@/paths" });

    expect({ inside, outside }).toEqual({ inside: "own", outside: "outside" });
  });
});

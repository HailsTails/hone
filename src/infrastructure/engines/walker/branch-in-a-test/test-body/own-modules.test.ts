import { assert, describe, expect, it, vi } from "vitest";

import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerDisk } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { createModuleOriginReader } from "./own-modules.ts";

const ORIGIN_ROWS: readonly {
  readonly name: string;
  readonly files: readonly RepoPath[];
  readonly texts: Readonly<Record<string, string>>;
  readonly file: RepoPath;
  readonly specifier: string;
  readonly origin: "own" | "outside";
}[] = [
  {
    name: "a relative module",
    files: [],
    texts: {},
    file: repoPathOf("src/a.test.ts"),
    specifier: "./paths.ts",
    origin: "own",
  },
  {
    name: "a # subpath import",
    files: [],
    texts: {},
    file: repoPathOf("src/a.test.ts"),
    specifier: "#src/paths.ts",
    origin: "own",
  },
  {
    name: "a package some package.json names",
    files: [repoPathOf("package.json"), repoPathOf("packages/paths/package.json")],
    texts: {
      "package.json": '{ "name": "app" }',
      "packages/paths/package.json": '{ "name": "@app/paths" }',
    },
    file: repoPathOf("src/a.test.ts"),
    specifier: "@app/paths",
    origin: "own",
  },
  {
    name: "a subpath of a package some package.json names",
    files: [repoPathOf("packages/paths/package.json")],
    texts: { "packages/paths/package.json": '{ "name": "@app/paths" }' },
    file: repoPathOf("src/a.test.ts"),
    specifier: "@app/paths/posix",
    origin: "own",
  },
  {
    name: "a package that only starts with an own package's name",
    files: [repoPathOf("packages/paths/package.json")],
    texts: { "packages/paths/package.json": '{ "name": "@app/paths" }' },
    file: repoPathOf("src/a.test.ts"),
    specifier: "@app/paths-extra",
    origin: "outside",
  },
  {
    name: "a package named only by a package.json in node_modules",
    files: [repoPathOf("node_modules/react/package.json")],
    texts: { "node_modules/react/package.json": '{ "name": "react" }' },
    file: repoPathOf("src/a.test.ts"),
    specifier: "react",
    origin: "outside",
  },
  {
    name: "a package named only by a package.json in a dist folder",
    files: [repoPathOf("packages/paths/dist/package.json")],
    texts: { "packages/paths/dist/package.json": '{ "name": "@app/paths-dist" }' },
    file: repoPathOf("src/a.test.ts"),
    specifier: "@app/paths-dist",
    origin: "outside",
  },
  {
    name: "a package named by a package.json without a name",
    files: [repoPathOf("package.json")],
    texts: { "package.json": '{ "private": true }' },
    file: repoPathOf("src/a.test.ts"),
    specifier: "app",
    origin: "outside",
  },
  {
    name: "a package named by a package.json that does not parse",
    files: [repoPathOf("package.json")],
    texts: { "package.json": "{ name" },
    file: repoPathOf("src/a.test.ts"),
    specifier: "app",
    origin: "outside",
  },
  {
    name: "a node: module",
    files: [],
    texts: {},
    file: repoPathOf("src/a.test.ts"),
    specifier: "node:path",
    origin: "outside",
  },
  {
    name: "a wildcard alias into the repository",
    files: [repoPathOf("tsconfig.json"), repoPathOf("src/paths.ts")],
    texts: {
      "tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "src/paths.ts": "",
    },
    file: repoPathOf("src/a.test.ts"),
    specifier: "@/paths",
    origin: "own",
  },
  {
    name: "an exact alias into the repository under a baseUrl",
    files: [repoPathOf("tsconfig.json"), repoPathOf("src/paths.ts")],
    texts: {
      "tsconfig.json":
        '{ "compilerOptions": { "baseUrl": "src", "paths": { "paths": ["paths.ts"] } } }',
      "src/paths.ts": "",
    },
    file: repoPathOf("src/a.test.ts"),
    specifier: "paths",
    origin: "own",
  },
  {
    name: "a module a baseUrl alone reaches in the repository",
    files: [repoPathOf("tsconfig.json"), repoPathOf("src/paths.ts")],
    texts: {
      "tsconfig.json": '{ "compilerOptions": { "baseUrl": "." } }',
      "src/paths.ts": "",
    },
    file: repoPathOf("src/a.test.ts"),
    specifier: "src/paths",
    origin: "own",
  },
  {
    name: "an alias declared in a config the governing config extends",
    files: [
      repoPathOf("tsconfig.json"),
      repoPathOf("tsconfig.base.json"),
      repoPathOf("src/paths.ts"),
    ],
    texts: {
      "tsconfig.json": '{ "extends": "./tsconfig.base.json" }',
      "tsconfig.base.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "src/paths.ts": "",
    },
    file: repoPathOf("src/a.test.ts"),
    specifier: "@/paths",
    origin: "own",
  },
  {
    name: "an alias in the nearest tsconfig.json above the test file",
    files: [
      repoPathOf("tsconfig.json"),
      repoPathOf("packages/web/tsconfig.json"),
      repoPathOf("packages/web/src/paths.ts"),
    ],
    texts: {
      "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
      "packages/web/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "packages/web/src/paths.ts": "",
    },
    file: repoPathOf("packages/web/src/a.test.ts"),
    specifier: "@/paths",
    origin: "own",
  },
  {
    name: "an alias only another folder's tsconfig.json declares",
    files: [
      repoPathOf("tsconfig.json"),
      repoPathOf("packages/web/tsconfig.json"),
      repoPathOf("packages/web/src/paths.ts"),
    ],
    texts: {
      "tsconfig.json": '{ "compilerOptions": { "strict": true } }',
      "packages/web/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "packages/web/src/paths.ts": "",
    },
    file: repoPathOf("packages/api/src/a.test.ts"),
    specifier: "@/paths",
    origin: "outside",
  },
  {
    name: "an alias in a tsconfig.json under a generated folder",
    files: [repoPathOf("dist/tsconfig.json"), repoPathOf("dist/src/paths.ts")],
    texts: {
      "dist/tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "dist/src/paths.ts": "",
    },
    file: repoPathOf("dist/src/a.test.ts"),
    specifier: "@/paths",
    origin: "outside",
  },
  {
    name: "an alias into node_modules",
    files: [repoPathOf("tsconfig.json"), repoPathOf("node_modules/vendor/index.ts")],
    texts: {
      "tsconfig.json":
        '{ "compilerOptions": { "paths": { "vendor": ["./node_modules/vendor/index.ts"] } } }',
      "node_modules/vendor/index.ts": "",
    },
    file: repoPathOf("src/a.test.ts"),
    specifier: "vendor",
    origin: "outside",
  },
  {
    name: "an alias whose target does not exist",
    files: [repoPathOf("tsconfig.json")],
    texts: { "tsconfig.json": '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }' },
    file: repoPathOf("src/a.test.ts"),
    specifier: "@/paths",
    origin: "outside",
  },
  {
    name: "a bare specifier under a config without paths or baseUrl",
    files: [repoPathOf("tsconfig.json"), repoPathOf("src/paths.ts")],
    texts: { "tsconfig.json": '{ "compilerOptions": { "strict": true } }', "src/paths.ts": "" },
    file: repoPathOf("src/a.test.ts"),
    specifier: "src/paths",
    origin: "outside",
  },
  {
    name: "a bare specifier with no tsconfig.json above the test file",
    files: [repoPathOf("src/paths.ts")],
    texts: { "src/paths.ts": "" },
    file: repoPathOf("src/a.test.ts"),
    specifier: "src/paths",
    origin: "outside",
  },
];

describe("createModuleOriginReader", () => {
  it.each(ORIGIN_ROWS)(
    "places $name as $origin",
    async ({ files, texts, file, specifier, origin }) => {
      const loaded = await loadParsePort({
        peers: defaultTypeScriptPeers({
          installRoot: `${import.meta.dirname}/../../../../../..`,
          installForm: "source",
        }),
      });
      assert(loaded.outcome === "ok");
      const readModuleOrigin = createModuleOriginReader({
        repository: {
          files,
          exists: vi.fn().mockReturnValue("present"),
          disk: textsDisk({ root: "/repo", texts }),
          testFiles: DEFAULT_TEST_FILES,
        },
        syntaxApi: {
          ...loaded.value.syntaxApi,
          sys: {
            ...loaded.value.syntaxApi.sys,
            readDirectory: vi.fn<SyntaxApi["sys"]["readDirectory"]>().mockReturnValue([]),
          },
        },
      });

      const read = readModuleOrigin({ file, specifier });

      expect(read).toBe(origin);
    },
  );

  it("places an alias whose target is outside the repository as outside", async () => {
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
        files: [repoPathOf("tsconfig.json")],
        exists: vi.fn().mockReturnValue("present"),
        disk: { ...work, root: "/work/repo" },
        testFiles: DEFAULT_TEST_FILES,
      },
      syntaxApi: {
        ...loaded.value.syntaxApi,
        sys: {
          ...loaded.value.syntaxApi.sys,
          readDirectory: vi.fn<SyntaxApi["sys"]["readDirectory"]>().mockReturnValue([]),
        },
      },
    });

    const read = readModuleOrigin({ file: repoPathOf("src/a.test.ts"), specifier: "shared" });

    expect(read).toBe("outside");
  });

  it("reads each tsconfig.json once for every test file it governs", async () => {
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
    const textAt = vi
      .fn<WalkerDisk["textAt"]>()
      .mockReturnValueOnce({
        outcome: "ok",
        value: '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      })
      .mockReturnValue({ outcome: "failed", error: { detail: "not read in this test" } });
    const readModuleOrigin = createModuleOriginReader({
      repository: {
        files: [repoPathOf("tsconfig.json"), repoPathOf("src/paths.ts")],
        exists: vi.fn().mockReturnValue("present"),
        disk: { ...disk, textAt },
        testFiles: DEFAULT_TEST_FILES,
      },
      syntaxApi: {
        ...loaded.value.syntaxApi,
        sys: {
          ...loaded.value.syntaxApi.sys,
          readDirectory: vi.fn<SyntaxApi["sys"]["readDirectory"]>().mockReturnValue([]),
        },
      },
    });

    readModuleOrigin({ file: repoPathOf("src/a.test.ts"), specifier: "@/paths" });
    readModuleOrigin({ file: repoPathOf("src/b.test.ts"), specifier: "@/paths" });
    readModuleOrigin({ file: repoPathOf("src/c.test.ts"), specifier: "@/other" });

    expect(textAt.mock.calls).toEqual([[{ path: "/repo/tsconfig.json" }]]);
  });

  it("reads an alias from the referenced config that holds the test file, as in a Vite solution", async () => {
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
        files: [
          repoPathOf("tsconfig.json"),
          repoPathOf("tsconfig.app.json"),
          repoPathOf("src/paths.ts"),
        ],
        exists: vi.fn().mockReturnValue("present"),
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
      },
      syntaxApi: { ...realTypeScript, sys: { ...realTypeScript.sys, readDirectory } },
    });

    const inside = readModuleOrigin({ file: repoPathOf("src/a.test.ts"), specifier: "@/paths" });
    const outside = readModuleOrigin({ file: repoPathOf("e2e/a.test.ts"), specifier: "@/paths" });

    expect({ inside, outside }).toEqual({ inside: "own", outside: "outside" });
  });
});

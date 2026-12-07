import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import {
  createGoverningTsconfigReader,
  createParsedTsconfigReader,
  type ParsedTsconfig,
  type ReadParsedTsconfig,
} from "./governing-tsconfig.ts";

describe("createGoverningTsconfigReader", () => {
  it("picks the first referenced config whose files hold the test file when the nearest holds none", async () => {
    const paths = everyOk({
      entries: [
        "tsconfig.json",
        "tsconfig.app.json",
        "tsconfig.node.json",
        "src/a.test.ts",
      ] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigPath, tsconfigApp, tsconfigNode, aTest] = paths.value;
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
      .mockReturnValueOnce(["/repo/src/a.test.ts"])
      .mockReturnValueOnce(["/repo/vite.config.ts"]);
    const readParsedTsconfig = createParsedTsconfigReader({
      syntaxApi: { ...realTypeScript, sys: { ...realTypeScript.sys, readDirectory } },
      disk: textsDisk({
        root: "/repo",
        texts: {
          "tsconfig.json":
            '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.node.json" }] }',
          "tsconfig.app.json": '{ "include": ["src"] }',
          "tsconfig.node.json": '{ "include": ["vite.config.ts"] }',
        },
      }),
    });
    const readGoverningTsconfig = createGoverningTsconfigReader({
      files: [tsconfigPath, tsconfigApp, tsconfigNode],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: aTest });

    expect(governing).toBe("tsconfig.app.json");
  });

  it("falls back to the nearest tsconfig.json when no referenced config holds the test file", async () => {
    const paths = everyOk({
      entries: ["tsconfig.json", "tsconfig.app.json", "e2e/a.test.ts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigPath, tsconfigApp, aTest] = paths.value;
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
      .mockReturnValueOnce(["/repo/src/a.ts"]);
    const readParsedTsconfig = createParsedTsconfigReader({
      syntaxApi: { ...realTypeScript, sys: { ...realTypeScript.sys, readDirectory } },
      disk: textsDisk({
        root: "/repo",
        texts: {
          "tsconfig.json": '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }',
          "tsconfig.app.json": '{ "include": ["src"] }',
        },
      }),
    });
    const readGoverningTsconfig = createGoverningTsconfigReader({
      files: [tsconfigPath, tsconfigApp],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: aTest });

    expect(governing).toBe("tsconfig.json");
  });

  it("keeps the nearest tsconfig.json that holds the test file without reading its references", async () => {
    const paths = everyOk({
      entries: [
        "packages/web/tsconfig.json",
        "packages/web/tsconfig.node.json",
        "packages/web/src/a.test.ts",
      ] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [webTsconfig, tsconfigNode, aTest] = paths.value;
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
      .mockReturnValueOnce(["/repo/packages/web/src/a.test.ts"]);
    const readParsedTsconfig = createParsedTsconfigReader({
      syntaxApi: { ...realTypeScript, sys: { ...realTypeScript.sys, readDirectory } },
      disk: textsDisk({
        root: "/repo",
        texts: {
          "packages/web/tsconfig.json":
            '{ "include": ["src"], "references": [{ "path": "./tsconfig.node.json" }] }',
          "packages/web/tsconfig.node.json": '{ "include": ["vite.config.ts"] }',
        },
      }),
    });
    const readGoverningTsconfig = createGoverningTsconfigReader({
      files: [webTsconfig, tsconfigNode],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: aTest });

    expect({ governing, listed: readDirectory.mock.calls.length }).toEqual({
      governing: "packages/web/tsconfig.json",
      listed: 1,
    });
  });

  it("walks the references of a nearest tsconfig.json once for every test file it does not hold", () => {
    const paths = everyOk({
      entries: ["tsconfig.app.json", "tsconfig.json", "src/a.test.ts", "src/b.test.ts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [tsconfigApp, tsconfigPath, aTest, bTest] = paths.value;
    const solution: ParsedTsconfig = {
      options: {},
      fileNames: new Set(),
      references: [{ kind: "repository", file: tsconfigApp }],
    };
    const app: ParsedTsconfig = {
      options: {},
      fileNames: new Set(["/repo/src/a.test.ts", "/repo/src/b.test.ts"]),
      references: [],
    };
    const readParsedTsconfig = vi
      .fn<ReadParsedTsconfig>()
      .mockReturnValueOnce(solution)
      .mockReturnValueOnce(solution)
      .mockReturnValueOnce(app)
      .mockReturnValueOnce(app)
      .mockReturnValueOnce(solution)
      .mockReturnValueOnce(app);
    const readGoverningTsconfig = createGoverningTsconfigReader({
      files: [tsconfigPath, tsconfigApp],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = [
      readGoverningTsconfig({ file: aTest }),
      readGoverningTsconfig({ file: bTest }),
    ];

    expect({ governing, read: readParsedTsconfig.mock.calls }).toEqual({
      governing: ["tsconfig.app.json", "tsconfig.app.json"],
      read: [
        [{ config: "tsconfig.json" }],
        [{ config: "tsconfig.json" }],
        [{ config: "tsconfig.app.json" }],
        [{ config: "tsconfig.app.json" }],
        [{ config: "tsconfig.json" }],
        [{ config: "tsconfig.app.json" }],
      ],
    });
  });

  it("names no config for a test file with no tsconfig.json above it", async () => {
    const paths = everyOk({
      entries: ["packages/web/tsconfig.json", "src/a.test.ts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [webTsconfig, aTest] = paths.value;
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const readGoverningTsconfig = createGoverningTsconfigReader({
      files: [webTsconfig],
      root: "/repo",
      readParsedTsconfig: createParsedTsconfigReader({
        syntaxApi: loaded.value.syntaxApi,
        disk: textsDisk({ root: "/repo", texts: {} }),
      }),
    });

    const governing = readGoverningTsconfig({ file: aTest });

    expect(governing).toBeUndefined();
  });
});

describe("createParsedTsconfigReader", () => {
  it("reads a config's options, files and references once", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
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
      .mockReturnValue(["/repo/src/a.ts"]);
    const readParsedTsconfig = createParsedTsconfigReader({
      syntaxApi: { ...realTypeScript, sys: { ...realTypeScript.sys, readDirectory } },
      disk: textsDisk({
        root: "/repo",
        texts: {
          "tsconfig.json":
            '{ "compilerOptions": { "baseUrl": "." }, "include": ["src"], "references": [{ "path": "./tsconfig.node.json" }] }',
          "tsconfig.node.json": "{}",
        },
      }),
    });

    const first = readParsedTsconfig({ config: tsconfigPath.value });

    const second = readParsedTsconfig({ config: tsconfigPath.value });

    expect({
      baseUrl: first.options.baseUrl,
      fileNames: first.fileNames,
      references: first.references,
      same: second === first,
      listed: readDirectory.mock.calls.length,
    }).toEqual({
      baseUrl: "/repo",
      fileNames: new Set(["/repo/src/a.ts"]),
      references: [{ kind: "repository", file: "tsconfig.node.json" }],
      same: true,
      listed: 1,
    });
  });
});

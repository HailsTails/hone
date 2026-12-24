import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createGoverningTsconfigReader, createTsconfigReaders } from "./governing-tsconfig.ts";
import { textsDisk } from "./pieces/walker-disk.ts";
import type { WalkerDisk } from "./pieces/walker-piece.ts";
import type { SyntaxApi } from "./toolchain/typescript-parse.ts";
import { defaultTypeScriptPeers, loadParsePort } from "./toolchain/typescript-toolchain.ts";

describe("createGoverningTsconfigReader", () => {
  it("picks the first referenced config whose files hold the test file when the nearest holds none", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const tsconfigNode = createRepoPath("tsconfig.node.json");
    assert(tsconfigNode.outcome === "ok");
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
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
    const { readParsedTsconfig } = createTsconfigReaders({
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
      files: [tsconfigPath.value, tsconfigApp.value, tsconfigNode.value],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: aTest.value });

    expect(governing).toBe("tsconfig.app.json");
  });

  it("falls back to the nearest tsconfig.json when no referenced config holds the test file", async () => {
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const aTest = createRepoPath("e2e/a.test.ts");
    assert(aTest.outcome === "ok");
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
    const { readParsedTsconfig } = createTsconfigReaders({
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
      files: [tsconfigPath.value, tsconfigApp.value],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: aTest.value });

    expect(governing).toBe("tsconfig.json");
  });

  it("keeps the nearest tsconfig.json that holds the test file without reading its references", async () => {
    const webTsconfig = createRepoPath("packages/web/tsconfig.json");
    assert(webTsconfig.outcome === "ok");
    const tsconfigNode = createRepoPath("packages/web/tsconfig.node.json");
    assert(tsconfigNode.outcome === "ok");
    const aTest = createRepoPath("packages/web/src/a.test.ts");
    assert(aTest.outcome === "ok");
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
    const { readParsedTsconfig } = createTsconfigReaders({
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
      files: [webTsconfig.value, tsconfigNode.value],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: aTest.value });

    expect({ governing, listed: readDirectory.mock.calls.length }).toEqual({
      governing: "packages/web/tsconfig.json",
      listed: 1,
    });
  });

  it("names the referenced config for every test file the nearest does not hold, listing each config's files once", async () => {
    const tsconfigApp = createRepoPath("tsconfig.app.json");
    assert(tsconfigApp.outcome === "ok");
    const tsconfigPath = createRepoPath("tsconfig.json");
    assert(tsconfigPath.outcome === "ok");
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
    const bTest = createRepoPath("src/b.test.ts");
    assert(bTest.outcome === "ok");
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
      .mockReturnValue(["/repo/src/a.test.ts", "/repo/src/b.test.ts"]);
    const { readParsedTsconfig } = createTsconfigReaders({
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
      files: [tsconfigPath.value, tsconfigApp.value],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = [
      readGoverningTsconfig({ file: aTest.value }),
      readGoverningTsconfig({ file: bTest.value }),
    ];

    expect({ governing, listed: readDirectory.mock.calls.length }).toEqual({
      governing: ["tsconfig.app.json", "tsconfig.app.json"],
      listed: 1,
    });
  });

  it("names no config for a test file with no tsconfig.json above it", async () => {
    const webTsconfig = createRepoPath("packages/web/tsconfig.json");
    assert(webTsconfig.outcome === "ok");
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { readParsedTsconfig } = createTsconfigReaders({
      syntaxApi: loaded.value.syntaxApi,
      disk: textsDisk({ root: "/repo", texts: {} }),
    });
    const readGoverningTsconfig = createGoverningTsconfigReader({
      files: [webTsconfig.value],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: aTest.value });

    expect(governing).toBeUndefined();
  });
});

describe("createTsconfigReaders", () => {
  it("reads a config's settings without listing its files", async () => {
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
    const tsconfigText = '{ "compilerOptions": { "baseUrl": "." }, "include": ["src"] }';
    const disk = textsDisk({ root: "/repo", texts: { "tsconfig.json": tsconfigText } });
    const readText = vi
      .fn<WalkerDisk["readText"]>()
      .mockReturnValue({ outcome: "ok", value: tsconfigText });
    const { readTsconfigSettings } = createTsconfigReaders({
      syntaxApi: { ...realTypeScript, sys: { ...realTypeScript.sys, readDirectory } },
      disk: { ...disk, readText },
    });

    const settings = readTsconfigSettings({ config: tsconfigPath.value });

    expect({
      baseUrl: settings.options.baseUrl,
      listed: readDirectory.mock.calls.length,
    }).toEqual({ baseUrl: "/repo", listed: 0 });
  });

  it("reads a config's text once for its settings and its files", async () => {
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
    const tsconfigText = '{ "compilerOptions": { "baseUrl": "." }, "include": ["src"] }';
    const disk = textsDisk({ root: "/repo", texts: { "tsconfig.json": tsconfigText } });
    const readText = vi
      .fn<WalkerDisk["readText"]>()
      .mockReturnValue({ outcome: "ok", value: tsconfigText });
    const { readParsedTsconfig, readTsconfigSettings } = createTsconfigReaders({
      syntaxApi: { ...realTypeScript, sys: { ...realTypeScript.sys, readDirectory } },
      disk: { ...disk, readText },
    });

    const settings = readTsconfigSettings({ config: tsconfigPath.value });
    const parsed = readParsedTsconfig({ config: tsconfigPath.value });

    expect({
      settings: settings.options.baseUrl,
      files: parsed.fileNames,
      read: readText.mock.calls,
    }).toEqual({
      settings: "/repo",
      files: new Set(["/repo/src/a.ts"]),
      read: [[{ path: "/repo/tsconfig.json" }]],
    });
  });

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
    const { readParsedTsconfig } = createTsconfigReaders({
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

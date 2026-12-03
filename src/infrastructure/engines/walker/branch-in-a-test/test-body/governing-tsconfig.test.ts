import type typescript from "typescript";
import { assert, describe, expect, it, vi } from "vitest";

import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { createGoverningTsconfigReader, createParsedTsconfigReader } from "./governing-tsconfig.ts";

describe("createGoverningTsconfigReader", () => {
  it("picks the first referenced config whose files hold the test file when the nearest holds none", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const realTypeScript = loaded.value.syntaxApi;
    const readDirectory = vi
      .fn<typescript.System["readDirectory"]>()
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
      files: [
        repoPathOf("tsconfig.json"),
        repoPathOf("tsconfig.app.json"),
        repoPathOf("tsconfig.node.json"),
      ],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: repoPathOf("src/a.test.ts") });

    expect(governing).toBe("tsconfig.app.json");
  });

  it("falls back to the nearest tsconfig.json when no referenced config holds the test file", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const realTypeScript = loaded.value.syntaxApi;
    const readDirectory = vi
      .fn<typescript.System["readDirectory"]>()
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
      files: [repoPathOf("tsconfig.json"), repoPathOf("tsconfig.app.json")],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: repoPathOf("e2e/a.test.ts") });

    expect(governing).toBe("tsconfig.json");
  });

  it("keeps the nearest tsconfig.json that holds the test file without reading its references", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const realTypeScript = loaded.value.syntaxApi;
    const readDirectory = vi
      .fn<typescript.System["readDirectory"]>()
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
      files: [
        repoPathOf("packages/web/tsconfig.json"),
        repoPathOf("packages/web/tsconfig.node.json"),
      ],
      root: "/repo",
      readParsedTsconfig,
    });

    const governing = readGoverningTsconfig({ file: repoPathOf("packages/web/src/a.test.ts") });

    expect({ governing, listed: readDirectory.mock.calls.length }).toEqual({
      governing: "packages/web/tsconfig.json",
      listed: 1,
    });
  });

  it("names no config for a test file with no tsconfig.json above it", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const readGoverningTsconfig = createGoverningTsconfigReader({
      files: [repoPathOf("packages/web/tsconfig.json")],
      root: "/repo",
      readParsedTsconfig: createParsedTsconfigReader({
        syntaxApi: loaded.value.syntaxApi,
        disk: textsDisk({ root: "/repo", texts: {} }),
      }),
    });

    const governing = readGoverningTsconfig({ file: repoPathOf("src/a.test.ts") });

    expect(governing).toBeUndefined();
  });
});

describe("createParsedTsconfigReader", () => {
  it("reads a config's options, files and references once", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const realTypeScript = loaded.value.syntaxApi;
    const readDirectory = vi
      .fn<typescript.System["readDirectory"]>()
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

    const first = readParsedTsconfig({ config: repoPathOf("tsconfig.json") });
    const second = readParsedTsconfig({ config: repoPathOf("tsconfig.json") });

    expect({
      baseUrl: first.options.baseUrl,
      fileNames: first.fileNames,
      references: first.references,
      same: second === first,
      listed: readDirectory.mock.calls.length,
    }).toEqual({
      baseUrl: "/repo",
      fileNames: ["/repo/src/a.ts"],
      references: [{ kind: "repository", file: "tsconfig.node.json" }],
      same: true,
      listed: 1,
    });
  });
});

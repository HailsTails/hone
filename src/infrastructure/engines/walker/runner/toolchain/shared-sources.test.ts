import { assert, describe, expect, it, vi } from "vitest";

import { createSharedSources } from "./shared-sources.ts";
import { type CompilerHost, defaultTypeScriptModules } from "./typescript-parse.ts";
import { loadParsePort, typeScriptPeersNamed } from "./typescript-toolchain.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const { CommonJS, ESNext: ESModule } = SYNTAX_API.ModuleKind;

const { ESNext } = SYNTAX_API.ScriptTarget;

describe("createSharedSources", () => {
  it.each([{ packageName: "typescript" }, { packageName: "typescript-floor" }] as const)(
    "reads and parses a file once for two tsconfigs that differ only in how they resolve imports, on $packageName",
    async ({ packageName }) => {
      const loaded = await loadParsePort({
        peers: typeScriptPeersNamed({
          installRoot: `${import.meta.dirname}/../../../../../..`,
          installForm: "source",
          packageName,
        }),
      });
      assert(loaded.outcome === "ok");
      const readFile = vi.fn<CompilerHost["readFile"]>().mockReturnValue("export const a = 1;\n");
      const sources = createSharedSources(loaded.value);

      const fromWeb = sources.useSources({
        options: {
          baseUrl: "/repo/web",
          paths: { "@/*": ["./src/*"] },
          pathsBasePath: "/repo/web",
        },
        host: { readFile },
        build: (readSource) => readSource("/repo/a.ts", ESNext),
      });
      const fromApi = sources.useSources({
        options: {
          baseUrl: "/repo/api",
          paths: { "~/*": ["./src/*"] },
          pathsBasePath: "/repo/api",
        },
        host: { readFile },
        build: (readSource) => readSource("/repo/a.ts", ESNext),
      });

      expect(fromWeb).toBeDefined();
      expect(fromApi).toBe(fromWeb);
      expect(readFile).toHaveBeenCalledExactlyOnceWith("/repo/a.ts");
    },
  );

  it.each([
    { name: "importHelpers", options: { importHelpers: true } },
    { name: "isolatedModules", options: { isolatedModules: true } },
    { name: "jsxImportSource", options: { jsxImportSource: "preact" } },
    { name: "verbatimModuleSyntax", options: { verbatimModuleSyntax: true } },
  ])("keeps files apart for $name when TypeScript's own key leaves it out", ({ options }) => {
    const registry = SYNTAX_API.createDocumentRegistry();
    const compilerKey = registry.getKeyForCompilationSettings({});
    const { mapOptionsToParsingKey } = createSharedSources({
      syntaxApi: {
        ...SYNTAX_API,
        createDocumentRegistry: () => ({
          ...registry,
          getKeyForCompilationSettings: () => compilerKey,
        }),
      },
    });
    const unset = mapOptionsToParsingKey({});

    const set = mapOptionsToParsingKey(options);

    expect(set).not.toBe(unset);
  });

  it.each([
    {
      difference: "the options that decide how a file is parsed",
      second: {
        options: { moduleDetection: SYNTAX_API.ModuleDetectionKind.Force },
        fileName: "/repo/a.ts",
        language: { languageVersion: ESNext },
      },
    },
    {
      difference: "the module format of the file",
      second: {
        options: {},
        fileName: "/repo/a.ts",
        language: { languageVersion: ESNext, impliedNodeFormat: ESModule },
      },
    },
    {
      difference: "the case of the file's name",
      second: {
        options: {},
        fileName: "/repo/A.ts",
        language: { languageVersion: ESNext },
      },
    },
  ] as const)("parses again for a difference in $difference", ({ second }) => {
    const readFile = vi.fn<CompilerHost["readFile"]>().mockReturnValue("export const a = 1;\n");
    const sources = createSharedSources({ syntaxApi: SYNTAX_API });

    const before = sources.useSources({
      options: {},
      host: { readFile },
      build: (readSource) => readSource("/repo/a.ts", { languageVersion: ESNext }),
    });
    const after = sources.useSources({
      options: second.options,
      host: { readFile },
      build: (readSource) => readSource(second.fileName, second.language),
    });

    expect(after).toBeDefined();
    expect(after).not.toBe(before);
  });

  it("parses a file as the program asks", () => {
    const sources = createSharedSources({ syntaxApi: SYNTAX_API });

    const tree = sources.useSources({
      options: {},
      host: { readFile: () => "" },
      build: (readSource) =>
        readSource("/repo/a.ts", { languageVersion: ESNext, impliedNodeFormat: CommonJS }),
    });

    expect(tree).toHaveProperty("impliedNodeFormat", CommonJS);
  });

  it("lets a file go once a program is built without it", () => {
    const readFile = vi.fn<CompilerHost["readFile"]>().mockReturnValue("");
    const sources = createSharedSources({ syntaxApi: SYNTAX_API });
    const shared = { options: {}, host: { readFile } };

    sources.useSources({ ...shared, build: (readSource) => readSource("/repo/a.ts", ESNext) });
    sources.useSources({ ...shared, build: (readSource) => readSource("/repo/b.ts", ESNext) });
    sources.useSources({ ...shared, build: (readSource) => readSource("/repo/a.ts", ESNext) });

    expect(readFile.mock.calls).toEqual([["/repo/a.ts"], ["/repo/b.ts"], ["/repo/a.ts"]]);
  });

  it("gives nothing for a file that can't be read", () => {
    const sources = createSharedSources({ syntaxApi: SYNTAX_API });

    const tree = sources.useSources({
      options: {},
      host: { readFile: () => undefined },
      build: (readSource) => readSource("/repo/gone.ts", ESNext),
    });

    expect(tree).toBeUndefined();
  });
});

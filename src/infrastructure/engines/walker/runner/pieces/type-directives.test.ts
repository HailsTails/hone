import { assert, describe, expect, it, vi } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Diagnostic, SyntaxApi } from "../toolchain/typescript-parse.ts";
import { defaultTypeScriptPeers, loadParsePort } from "../toolchain/typescript-toolchain.ts";
import {
  mapCommentsToInlineDisables,
  TYPE_DIRECTIVES,
  type TypeDirectiveReading,
  typeDirectiveReaderFor,
} from "./type-directives.ts";

const loadedParsePort = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});
const TYPE_EXPECTATION = "@ts-expect-" + "error";
const TYPE_IGNORE = "@ts-" + "ignore";
const TYPE_NOCHECK = "@ts-" + "nocheck";
const COMPILED_FILE = "/virtual/directive.ts";
const COMPILED_JSX_FILE = "/virtual/directive.tsx";
const TYPE_ERROR_LINE = 'export const broken: number = "text";';
const JSX_DECLARATIONS =
  "declare global { namespace JSX { interface IntrinsicElements { div: {} } interface Element {} } }\nconst n = { bar: 1 };\n";

const mapSourceToDiagnostics = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly source: string;
  readonly file: string;
}): readonly Diagnostic[] => {
  const { syntaxApi, source, file } = request;
  const sourceFile = syntaxApi.createSourceFile(file, source, syntaxApi.ScriptTarget.Latest, true);
  const program = syntaxApi.createProgram({
    rootNames: [file],
    options: {
      noEmit: true,
      strict: true,
      noLib: true,
      types: [],
      jsx: syntaxApi.JsxEmit.Preserve,
    },
    host: {
      getSourceFile: () => sourceFile,
      getDefaultLibFileName: () => "lib.d.ts",
      writeFile: () => undefined,
      getCurrentDirectory: () => "/",
      getCanonicalFileName: (fileName) => fileName,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => "\n",
      fileExists: () => true,
      readFile: () => source,
    },
  });
  return program.getSemanticDiagnostics(sourceFile);
};

describe("the typescript line", () => {
  it("loads TypeScript 6 from the development install", () => {
    assert(loadedParsePort.outcome === "ok");

    const version = loadedParsePort.value.syntaxApi.version;

    expect(version).toMatch(/^6\./);
  });
});

describe("typeDirectiveReaderFor, read as the installed TypeScript honours each directive", () => {
  it.each<{
    readonly name: string;
    readonly directive: string;
    readonly before: string;
    readonly commentAt: number;
    readonly diagnostics: number;
    readonly read: TypeDirectiveReading | undefined;
  }>([
    {
      name: "an ignore in a line comment",
      directive: `// ${TYPE_IGNORE}`,
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-ignore", tail: "" },
    },
    {
      name: "an expectation in a line comment",
      directive: `// ${TYPE_EXPECTATION}`,
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-expect-error", tail: "" },
    },
    {
      name: "an expectation in a triple-slash comment",
      directive: `/// ${TYPE_EXPECTATION} legacy`,
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-expect-error", tail: " legacy" },
    },
    {
      name: "a nocheck in a triple-slash comment",
      directive: `/// ${TYPE_NOCHECK}`,
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-nocheck", tail: "" },
    },
    {
      name: "an ignore on the last line of a block comment",
      directive: `/*\n * reason\n * ${TYPE_IGNORE} */`,
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-ignore", tail: " */" },
    },
    {
      name: "an expectation after slashes on the last line of a block comment",
      directive: `/* reason\n//// ${TYPE_EXPECTATION} */`,
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-expect-error", tail: " */" },
    },
    {
      name: "an ignore on a one-line doc comment",
      directive: `/** ${TYPE_IGNORE} */`,
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-ignore", tail: " */" },
    },
    {
      name: "a nocheck after a leading block comment",
      directive: `// ${TYPE_NOCHECK}`,
      before: "/* header */\n",
      commentAt: 12,
      diagnostics: 0,
      read: { directive: "@ts-nocheck", tail: "" },
    },
    {
      name: "an ignore on the first line of a longer block comment",
      directive: `/* ${TYPE_IGNORE}\n * reason\n */`,
      before: "",
      commentAt: 0,
      diagnostics: 1,
      read: undefined,
    },
    {
      name: "an ignore above the closing line of a block comment",
      directive: `/*\n * ${TYPE_IGNORE}\n */`,
      before: "",
      commentAt: 0,
      diagnostics: 1,
      read: undefined,
    },
    {
      name: "an ignore with a longer name",
      directive: "// @ts-ignored",
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-ignore", tail: "d" },
    },
    {
      name: "a nocheck in capitals",
      directive: "// @TS-NOCHECK",
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-nocheck", tail: "" },
    },
    {
      name: "a nocheck followed by a colon",
      directive: "// @ts-nocheck: legacy",
      before: "",
      commentAt: 0,
      diagnostics: 0,
      read: { directive: "@ts-nocheck", tail: ": legacy" },
    },
    {
      name: "an ignore in mixed case",
      directive: "// @Ts-Ignore",
      before: "",
      commentAt: 0,
      diagnostics: 1,
      read: undefined,
    },
    {
      name: "a nocheck with a longer name",
      directive: "// @ts-nocheck-later",
      before: "",
      commentAt: 0,
      diagnostics: 1,
      read: undefined,
    },
    {
      name: "an ignore after four slashes",
      directive: `//// ${TYPE_IGNORE}`,
      before: "",
      commentAt: 0,
      diagnostics: 1,
      read: undefined,
    },
    {
      name: "a nocheck in a block comment",
      directive: `/* ${TYPE_NOCHECK} */`,
      before: "",
      commentAt: 0,
      diagnostics: 1,
      read: undefined,
    },
    {
      name: "a nocheck in a doc comment",
      directive: `/** ${TYPE_NOCHECK} */`,
      before: "",
      commentAt: 0,
      diagnostics: 1,
      read: undefined,
    },
    {
      name: "a nocheck after code",
      directive: `// ${TYPE_NOCHECK}`,
      before: "const first = 1;\n",
      commentAt: 16,
      diagnostics: 1,
      read: undefined,
    },
  ])(
    "reads $name the way the compiler does",
    ({ directive, before, commentAt, diagnostics, read }) => {
      assert(loadedParsePort.outcome === "ok");
      const syntaxApi = loadedParsePort.value.syntaxApi;
      const source = `${before}${directive}\n${TYPE_ERROR_LINE}\n`;
      const sourceFile = syntaxApi.createSourceFile(
        "src/directive.ts",
        source,
        syntaxApi.ScriptTarget.Latest,
        true,
      );
      const ranges = syntaxApi.getLeadingCommentRanges(source, commentAt);
      assert(ranges !== undefined);
      const [range] = ranges;
      assert(range !== undefined);
      const readDirective = typeDirectiveReaderFor({ sourceFile, syntaxApi });

      const compiled = mapSourceToDiagnostics({ syntaxApi, source, file: COMPILED_FILE });
      const reading = readDirective({ range });

      expect({ diagnostics: compiled.length, read: reading }).toEqual({ diagnostics, read });
    },
  );

  it.each<{
    readonly name: string;
    readonly markup: string;
    readonly commentAt: number;
    readonly diagnostics: number;
    readonly read: TypeDirectiveReading | undefined;
  }>([
    {
      name: "an ignore in a line comment before a statement",
      markup: `// ${TYPE_IGNORE}\nexport const view = n.foo;\n`,
      commentAt: -1,
      diagnostics: 0,
      read: { directive: "@ts-ignore", tail: "" },
    },
    {
      name: "an ignore in a line comment inside braces",
      markup: `export const view = <div>{\n  // ${TYPE_IGNORE}\n  n.foo}</div>;\n`,
      commentAt: 26,
      diagnostics: 0,
      read: { directive: "@ts-ignore", tail: "" },
    },
    {
      name: "an ignore-shaped line in JSX text",
      markup: `export const view = <div>\n  // ${TYPE_IGNORE}\n  {n.foo}</div>;\n`,
      commentAt: 25,
      diagnostics: 1,
      read: undefined,
    },
  ])(
    "reads $name in a .tsx file the way the compiler does",
    ({ markup, commentAt, diagnostics, read }) => {
      assert(loadedParsePort.outcome === "ok");
      const syntaxApi = loadedParsePort.value.syntaxApi;
      const source = `${JSX_DECLARATIONS}${markup}`;
      const sourceFile = syntaxApi.createSourceFile(
        "src/directive.tsx",
        source,
        syntaxApi.ScriptTarget.Latest,
        true,
      );
      const ranges = syntaxApi.getLeadingCommentRanges(source, JSX_DECLARATIONS.length + commentAt);
      assert(ranges !== undefined);
      const [range] = ranges;
      assert(range !== undefined);
      const readDirective = typeDirectiveReaderFor({ sourceFile, syntaxApi });

      const compiled = mapSourceToDiagnostics({ syntaxApi, source, file: COMPILED_JSX_FILE });
      const reading = readDirective({ range });

      expect({ diagnostics: compiled.length, read: reading }).toEqual({ diagnostics, read });
    },
  );

  it("reads the text after the directive as its tail", () => {
    assert(loadedParsePort.outcome === "ok");
    const syntaxApi = loadedParsePort.value.syntaxApi;
    const source = `// ${TYPE_EXPECTATION} reason (#42)\n${TYPE_ERROR_LINE}\n`;
    const sourceFile = syntaxApi.createSourceFile(
      "src/directive.ts",
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const ranges = syntaxApi.getLeadingCommentRanges(source, 0);
    assert(ranges !== undefined);
    const [range] = ranges;
    assert(range !== undefined);
    const readDirective = typeDirectiveReaderFor({ sourceFile, syntaxApi });

    const reading = readDirective({ range });

    expect(reading).toEqual({ directive: "@ts-expect-error", tail: " reason (#42)" });
  });

  it("names the three directives the compiler honours as escapes", () => {
    expect(TYPE_DIRECTIVES).toEqual([TYPE_EXPECTATION, TYPE_IGNORE, TYPE_NOCHECK]);
  });
});

describe("mapCommentsToInlineDisables", () => {
  it("reads a directive on its lines as reaching its lines, and @ts-nocheck as reaching the end of the file", () => {
    assert(loadedParsePort.outcome === "ok");
    const syntaxApi = loadedParsePort.value.syntaxApi;
    const file = createRepoPath("src/order.ts");
    assert(file.outcome === "ok");
    const source = `// ${TYPE_NOCHECK}\n// ${TYPE_EXPECTATION} legacy shape\n// ${TYPE_IGNORE}\n${TYPE_ERROR_LINE}\n`;
    const sourceFile = syntaxApi.createSourceFile(
      "src/order.ts",
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const comments = syntaxApi.getLeadingCommentRanges(source, 0);
    assert(comments !== undefined);
    const anchorAt = vi
      .fn()
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 2, column: 0 })
      .mockReturnValueOnce({ line: 3, column: 0 });

    const escapes = mapCommentsToInlineDisables({
      sourceFile,
      syntaxApi,
      file: file.value,
      comments,
      escapes: [{ check: "claimed-type#unlisted-cast-site", directives: [...TYPE_DIRECTIVES] }],
      anchorAt,
    });

    expect(escapes).toEqual([
      {
        kind: "inline-disable",
        check: "claimed-type#unlisted-cast-site",
        file: "src/order.ts",
        line: 1,
        text: "// @ts-nocheck",
        reach: "one-check",
        extent: "to-end-of-file",
      },
      {
        kind: "inline-disable",
        check: "claimed-type#unlisted-cast-site",
        file: "src/order.ts",
        line: 2,
        text: "// @ts-expect-error legacy shape",
        reach: "one-check",
        extent: "lines",
      },
      {
        kind: "inline-disable",
        check: "claimed-type#unlisted-cast-site",
        file: "src/order.ts",
        line: 3,
        text: "// @ts-ignore",
        reach: "one-check",
        extent: "lines",
      },
    ]);
  });
});

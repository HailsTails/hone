import { describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../toolchain/typescript-parse.ts";
import { createCodeLines } from "./code-text.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("code lines", () => {
  it("blanks string literal contents and keeps the quotes", () => {
    const source = `const text = "new Date()";\nconst other = 'for (x)';\n`;
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/text.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: `const text = "new Date()";`, code: `const text = "          ";` },
      { source: "const other = 'for (x)';", code: "const other = '       ';" },
      { source: "", code: "" },
    ]);
  });

  it("blanks template literal text across lines and keeps its substitutions as code", () => {
    const source = "const text = `a\nb ${new Date()} c ${count} d`;\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/text.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: "const text = `a", code: "const text = ` " },
      { source: "b ${new Date()} c ${count} d`;", code: "  ${new Date()}   ${count}  `;" },
      { source: "", code: "" },
    ]);
  });

  it("blanks a template literal with no substitution", () => {
    const source = "const text = `switch (k) {`;\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/text.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: "const text = `switch (k) {`;", code: "const text = `            `;" },
      { source: "", code: "" },
    ]);
  });

  it("blanks a regular expression body and keeps its delimiters and flags", () => {
    const source = "const pattern = /for\\s*\\(/gu;\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/text.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: "const pattern = /for\\s*\\(/gu;", code: "const pattern = /        /gu;" },
      { source: "", code: "" },
    ]);
  });

  it("blanks rendered JSX text and keeps executable expressions in place", () => {
    const source = "const view = <p>for (x of xs)\r\n  while (ready) {new Date()}</p>;\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/view.tsx",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: "const view = <p>for (x of xs)", code: "const view = <p>             " },
      { source: "  while (ready) {new Date()}</p>;", code: "                {new Date()}</p>;" },
      { source: "", code: "" },
    ]);
  });

  it("keeps whitespace between tokens as written", () => {
    const source = "new\tDate();\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/text.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: "new\tDate();", code: "new\tDate();" },
      { source: "", code: "" },
    ]);
  });

  it("blanks line, block and documentation comments and splits on CRLF", () => {
    const source =
      "/**\n * new Date()\n */\nconst value = 1; // for (x)\r\n/* while (y) */ const next = 2;\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/text.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: "/**", code: "   " },
      { source: " * new Date()", code: "             " },
      { source: " */", code: "   " },
      { source: "const value = 1; // for (x)", code: "const value = 1;           " },
      { source: "/* while (y) */ const next = 2;", code: "                const next = 2;" },
      { source: "", code: "" },
    ]);
  });

  it("blanks a documentation comment that ends the file", () => {
    const source = "const value = 1;\n/** for (x) */\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/text.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: "const value = 1;", code: "const value = 1;" },
      { source: "/** for (x) */", code: "              " },
      { source: "", code: "" },
    ]);
  });

  it("blanks a comment before a string literal", () => {
    const source = "call(/* for (x) */ 'y');\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/text.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: "call(/* for (x) */ 'y');", code: "call(              ' ');" },
      { source: "", code: "" },
    ]);
  });

  it("blanks a JSX attribute's text and keeps its quotes", () => {
    const source = "const view = <p title='for (x)' />;\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/view.tsx",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      {
        source: "const view = <p title='for (x)' />;",
        code: "const view = <p title='       ' />;",
      },
      { source: "", code: "" },
    ]);
  });

  it("blanks a string literal in a nullable type", () => {
    const source = "let text: ?'for (x)';\n";
    const sourceFile = SYNTAX_API.createSourceFile(
      "src/text.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const codeLines = createCodeLines({ sourceFile, syntaxApi: SYNTAX_API });

    expect(codeLines).toEqual([
      { source: "let text: ?'for (x)';", code: "let text: ?'       ';" },
      { source: "", code: "" },
    ]);
  });
});

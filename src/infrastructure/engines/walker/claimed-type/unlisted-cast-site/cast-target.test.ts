import { describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { mapTypeNodeToTargetText } from "./cast-target.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapTypeNodeToTargetText", () => {
  it.each([
    { name: "a generic written tight", source: "raw as Foo<A,B>;", typeAt: 2, target: "Foo<A, B>" },
    {
      name: "a generic written loose",
      source: "raw as Foo< A ,  B >;",
      typeAt: 2,
      target: "Foo<A, B>",
    },
    {
      name: "an angle-bracket assertion",
      source: "<Foo<A, B>>raw;",
      typeAt: 1,
      target: "Foo<A, B>",
    },
    {
      name: "a qualified name, as written",
      source: "raw as ns.Thing;",
      typeAt: 2,
      target: "ns.Thing",
    },
    {
      name: "an object type across lines, with a comment",
      source: "raw as {\n  // the id\n  readonly id: string;\n};",
      typeAt: 2,
      target: "{ readonly id: string; }",
    },
    { name: "unknown", source: "raw as unknown;", typeAt: 2, target: "unknown" },
  ])("writes $name as one stable line", ({ source, typeAt, target }) => {
    const sourceFile = SYNTAX_API.createSourceFile(
      "casts.ts",
      source,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const typeNode = sourceFile
      .getChildAt(0, sourceFile)
      .getChildAt(0, sourceFile)
      .getChildAt(0, sourceFile)
      .getChildAt(typeAt, sourceFile);

    const written = mapTypeNodeToTargetText({ typeNode, sourceFile, syntaxApi: SYNTAX_API });

    expect(written).toBe(target);
  });
});

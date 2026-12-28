import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../toolchain/typescript-parse.ts";
import { mapCalleeToChain, mapCallToKind } from "./test-calls.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapCalleeToChain", () => {
  it.each([
    { text: "it.each([1]);", chain: ["it", "each"] },
    { text: 'it["only"];', chain: ["it", "only"] },
    { text: "(describe.each`a`);", chain: ["describe", "each"] },
    { text: "[1];", chain: undefined },
  ])("reads the names in $text", ({ text, chain }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const read = mapCalleeToChain({ syntaxApi: SYNTAX_API, node: statement.expression });

    expect(read).toEqual(chain);
  });
});

describe("mapCallToKind", () => {
  it.each([
    { text: 'it("reads", work);', kind: "test" },
    { text: 'test.concurrent.each([1])("reads", work);', kind: "test" },
    { text: 'it.skip("reads", work);', kind: "skipped-test" },
    { text: 'it("reads", { skip: true }, work);', kind: "skipped-test" },
    { text: 'it("reads", { skip: false }, work);', kind: "test" },
    { text: 'describe("reader", work);', kind: "suite" },
    { text: 'xdescribe("reader", work);', kind: "skipped-suite" },
    { text: 'it.extend({ page: "one" });', kind: "other" },
    { text: "it;", kind: "other" },
  ])("sorts $text as $kind", ({ text, kind }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const sorted = mapCallToKind({ syntaxApi: SYNTAX_API, node: statement.expression });

    expect(sorted).toBe(kind);
  });
});

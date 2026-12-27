import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../toolchain/typescript-parse.ts";
import { outermostParenthesesOf, withoutParentheses } from "./syntax-parentheses.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("syntax parentheses", () => {
  it("steps between a nested expression and its outermost parentheses", () => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      "((readOrder()));",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const outer = statement.expression;

    const unwrapped = withoutParentheses({ syntaxApi: SYNTAX_API, node: outer });
    const unwrappedText = unwrapped.getText(source);
    const outermost = outermostParenthesesOf({ syntaxApi: SYNTAX_API, node: unwrapped });

    expect(unwrappedText).toBe("readOrder()");
    expect(outermost).toBe(outer);
  });
});

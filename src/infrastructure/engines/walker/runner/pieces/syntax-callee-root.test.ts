import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../toolchain/typescript-parse.ts";
import { calleeRootOf } from "./syntax-callee-root.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("calleeRootOf", () => {
  it("finds the root through a tagged table", () => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      'test.each`name | expected`("test", work);',
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const root = calleeRootOf({ syntaxApi: SYNTAX_API, node: statement.expression });

    assert.isDefined(root);
    expect(root.text).toBe("test");
  });

  it("looks through calls, members, non-null assertions and parentheses", () => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      '(it["each"]!([1]))("test", work);',
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const root = calleeRootOf({ syntaxApi: SYNTAX_API, node: statement.expression });

    assert.isDefined(root);
    expect(root.text).toBe("it");
  });
});

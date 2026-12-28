import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { mapNodeToInnerExpression } from "./inner-expression.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapNodeToInnerExpression", () => {
  it.each([
    "store;",
    "(store);",
    "await store;",
    "store!;",
    "store as Store;",
    "store satisfies Store;",
    "((await store)! as Store);",
  ])("finds the store in %s", (text) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const inner = mapNodeToInnerExpression({ syntaxApi: SYNTAX_API, node: statement.expression });

    assert(SYNTAX_API.isIdentifier(inner));
    expect(inner.text).toBe("store");
  });
});

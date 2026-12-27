import { assert, describe, expect, it } from "vitest";

import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { mapCallToOperations } from "./called-operations.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapCallToOperations", () => {
  it.each([
    { text: "createStore();", operation: "createStore" },
    { text: "new Store();", operation: "Store" },
    { text: "<Store.View />;", operation: "Store.View" },
    { text: "store.read();", operation: "store.read" },
  ])("reads the operations of what $text calls", ({ text, operation }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const called = mapCallToOperations({
      syntaxApi: SYNTAX_API,
      node: statement.expression,
      readOperations: (node) => [node.getText(), "other"],
    });

    expect(called).toEqual([operation, "other"]);
  });

  it("reads the operations of the component an element with children opens", () => {
    const text = "<Store>open</Store>;";
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    assert(SYNTAX_API.isJsxElement(statement.expression));

    const called = mapCallToOperations({
      syntaxApi: SYNTAX_API,
      node: statement.expression.openingElement,
      readOperations: (node) => [node.getText(), "other"],
    });

    expect(called).toEqual(["Store", "other"]);
  });

  it.each([
    { text: "createStore;" },
    { text: 'test("reads", work);' },
    { text: 'describe("store", work);' },
    { text: "expect(1).toBe(1);" },
  ])("names no operation in $text", ({ text }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const called = mapCallToOperations({
      syntaxApi: SYNTAX_API,
      node: statement.expression,
      readOperations: (node) => [node.getText(), "other"],
    });

    expect(called).toEqual([]);
  });
});

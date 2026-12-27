import { assert, describe, expect, it } from "vitest";

import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { createValueSources, mapNodeToCallable } from "./value-sources.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("createValueSources", () => {
  it("gives each variable only the values assigned to it", () => {
    const text =
      "let store;\nlet clock;\nstore = openStore();\nclock = openClock();\nstore = reopen();";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [store] = source.statements;
    assert.isDefined(store);
    assert(SYNTAX_API.isVariableStatement(store));
    const [declaration] = store.declarationList.declarations;
    assert.isDefined(declaration);
    const sources = createValueSources({
      syntaxApi: SYNTAX_API,
      sourceFile: source,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    const [first, second, ...others] = sources.readAssignedValues(declaration);

    assert.isDefined(first);
    assert.isDefined(second);
    const written = [first.assigned.getText(), second.assigned.getText()];

    expect(written).toEqual(["openStore()", "reopen()"]);
    expect(others).toEqual([]);
  });

  it.each([
    { name: "a hook", hook: "beforeEach", count: 1 },
    { name: "a call that is not the test runner's", hook: "withStore", count: 0 },
  ])("gives the test context $count values set in $name", ({ hook, count }) => {
    const text = `it("reads", (context) => {});\n${hook}((given) => { given.store = openStore(); });`;
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [test] = source.statements;
    assert.isDefined(test);
    assert(SYNTAX_API.isExpressionStatement(test));
    assert(SYNTAX_API.isCallExpression(test.expression));
    const testBody = test.expression.arguments[1];
    assert.isDefined(testBody);
    assert(SYNTAX_API.isArrowFunction(testBody));
    const [context] = testBody.parameters;
    assert.isDefined(context);
    const sources = createValueSources({
      syntaxApi: SYNTAX_API,
      sourceFile: source,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    const assigned = sources.readAssignedValues(context);

    expect(assigned).toHaveLength(count);
  });

  it("gives a second parameter of a test nothing set on the test context", () => {
    const text = 'it("reads", (context, other) => { context.store = openStore(); });';
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [test] = source.statements;
    assert.isDefined(test);
    assert(SYNTAX_API.isExpressionStatement(test));
    assert(SYNTAX_API.isCallExpression(test.expression));
    const testBody = test.expression.arguments[1];
    assert.isDefined(testBody);
    assert(SYNTAX_API.isArrowFunction(testBody));
    const other = testBody.parameters[1];
    assert.isDefined(other);
    const sources = createValueSources({
      syntaxApi: SYNTAX_API,
      sourceFile: source,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    const assigned = sources.readAssignedValues(other);

    expect(assigned).toEqual([]);
  });

  it("gives each value a function returns, and none of a function inside it", () => {
    const text =
      "function setup() { const inner = () => third; if (ready) return first; return second; }";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [setup] = source.statements;
    assert.isDefined(setup);
    const sources = createValueSources({
      syntaxApi: SYNTAX_API,
      sourceFile: source,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    const [first, second, ...others] = sources.readReturnedValues(setup);

    assert.isDefined(first);
    assert.isDefined(second);
    const written = [first.getText(), second.getText()];

    expect(written).toEqual(["first", "second"]);
    expect(others).toEqual([]);
  });

  it("gives nothing for a function that returns no value", () => {
    const text = "function setup() { return; }";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [setup] = source.statements;
    assert.isDefined(setup);
    const sources = createValueSources({
      syntaxApi: SYNTAX_API,
      sourceFile: source,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    const returned = sources.readReturnedValues(setup);

    expect(returned).toEqual([]);
  });

  it("gives the expression an arrow function holds as what it returns", () => {
    const text = "(() => openStore());";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    assert(SYNTAX_API.isParenthesizedExpression(statement.expression));
    const sources = createValueSources({
      syntaxApi: SYNTAX_API,
      sourceFile: source,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    const [returned] = sources.readReturnedValues(statement.expression.expression);

    assert.isDefined(returned);
    const written = returned.getText();

    expect(written).toBe("openStore()");
  });
});

describe("mapNodeToCallable", () => {
  it.each([
    { text: "() => 1", callable: "callable" },
    { text: "function () {}", callable: "callable" },
    { text: "class {}", callable: "other" },
  ])("says $text is $callable", ({ text, callable }) => {
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      `(${text});`,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    assert(SYNTAX_API.isParenthesizedExpression(statement.expression));

    const mapped = mapNodeToCallable({
      syntaxApi: SYNTAX_API,
      node: statement.expression.expression,
    });

    expect(mapped).toBe(callable);
  });

  it("says a method and a declared function are callable", () => {
    const text = "function read() {}\n({ read() {} });";
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [declared, statement] = source.statements;
    assert.isDefined(declared);
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    assert(SYNTAX_API.isParenthesizedExpression(statement.expression));
    const reader = statement.expression.expression;
    assert(SYNTAX_API.isObjectLiteralExpression(reader));
    const [method] = reader.properties;
    assert.isDefined(method);

    const mapped = [
      mapNodeToCallable({ syntaxApi: SYNTAX_API, node: declared }),
      mapNodeToCallable({ syntaxApi: SYNTAX_API, node: method }),
    ];

    expect(mapped).toEqual(["callable", "callable"]);
  });
});

import { assert, describe, expect, it } from "vitest";

import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { mapExpressionToRoot, mapFunctionToTestBody } from "./test-callback.ts";

const TEST_ROWS = [
  { name: "an it callback", source: 'it("runs", () => {\n  run();\n});\n' },
  { name: "a test callback", source: 'test("runs", () => {\n  run();\n});\n' },
  { name: "an it.only callback", source: 'it.only("runs", () => {\n  run();\n});\n' },
  {
    name: "an it.each callback",
    source: 'it.each(ROWS)("runs $name", ({ name }) => {\n  run(name);\n});\n',
  },
];

const OTHER_ROWS = [
  { name: "a describe callback", source: 'describe("runs", () => {\n  run();\n});\n', position: 1 },
  { name: "a hook callback", source: "beforeEach(() => {\n  run();\n});\n", position: 0 },
  {
    name: "an it callback with an expression body",
    source: 'it("runs", () => run());\n',
    position: 1,
  },
  {
    name: "a callback passed to an own function",
    source: 'run("runs", () => {\n  run();\n});\n',
    position: 1,
  },
];

describe("mapFunctionToTestBody", () => {
  it.each(TEST_ROWS)("gives the body of $name", async ({ source }) => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "runs.test.ts",
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [registration] = sourceFile.statements;
    assert.isDefined(registration);
    assert(syntaxApi.isExpressionStatement(registration));
    assert(syntaxApi.isCallExpression(registration.expression));
    const [, callback] = registration.expression.arguments;
    assert.isDefined(callback);
    assert(syntaxApi.isArrowFunction(callback));

    const testBody = mapFunctionToTestBody({ syntaxApi, node: callback });

    expect(testBody).toBe(callback.body);
  });

  it("gives the body of a test callback written as a function expression", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "runs.test.ts",
      'test("runs", function () {\n  run();\n});\n',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [registration] = sourceFile.statements;
    assert.isDefined(registration);
    assert(syntaxApi.isExpressionStatement(registration));
    assert(syntaxApi.isCallExpression(registration.expression));
    const [, callback] = registration.expression.arguments;
    assert.isDefined(callback);
    assert(syntaxApi.isFunctionExpression(callback));

    const testBody = mapFunctionToTestBody({ syntaxApi, node: callback });

    expect(testBody).toBe(callback.body);
  });

  it.each(OTHER_ROWS)("gives no body for $name", async ({ source, position }) => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "runs.test.ts",
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [registration] = sourceFile.statements;
    assert.isDefined(registration);
    assert(syntaxApi.isExpressionStatement(registration));
    assert(syntaxApi.isCallExpression(registration.expression));
    const callback = registration.expression.arguments[position];

    assert.isDefined(callback);
    const testBody = mapFunctionToTestBody({ syntaxApi, node: callback });

    expect(testBody).toBeUndefined();
  });

  it("gives no body for a function no call registers", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "runs.test.ts",
      "const runs = () => {\n  run();\n};\n",
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [declared] = sourceFile.statements;
    assert.isDefined(declared);
    assert(syntaxApi.isVariableStatement(declared));
    const [declaration] = declared.declarationList.declarations;
    assert.isDefined(declaration);
    const { initializer } = declaration;
    assert.isDefined(initializer);

    const testBody = mapFunctionToTestBody({ syntaxApi, node: initializer });

    expect(testBody).toBeUndefined();
  });
});

describe("mapExpressionToRoot", () => {
  it("reads through await, parentheses, calls, members and indexes to the root name", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({
        installRoot: `${import.meta.dirname}/../../../../../..`,
        installForm: "source",
      }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "runs.test.ts",
      "async () => await (rows.read)(1)[0];\n",
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = sourceFile.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isExpressionStatement(statement));
    assert(syntaxApi.isArrowFunction(statement.expression));

    const root = mapExpressionToRoot({ syntaxApi, node: statement.expression.body });

    assert(syntaxApi.isIdentifier(root));
    expect(root.text).toBe("rows");
  });
});

import { assert, describe, expect, it } from "vitest";

import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { createConstantReadLookup, findOneTestConstantForm } from "./one-test-constant.ts";
import type { TestBodyForm } from "./test-body-logic.ts";

const ONE_TEST_CONSTANT: TestBodyForm = {
  introducedIn: "1",
  describes: "logic",
  remedy: {
    fix: "Only one test reads this module constant, so that test's input sits away from it. Write the value in the test that reads it, and keep module constants for values several tests share.",
    form: "a-module-constant-one-test-reads",
  },
};

const INSTALL_ROOT = `${import.meta.dirname}/../../../../../..`;

const CONSTANT_ROWS = [
  {
    name: "a constant one test reads",
    source: 'const LINES = [2, 3];\nit("totals", () => {\n  const order = total(LINES);\n});',
    form: ONE_TEST_CONSTANT,
  },
  {
    name: "a constant one test reads twice",
    source:
      'const LINES = [2, 3];\nit("totals", () => {\n  const order = total(LINES);\n  const again = count(LINES);\n});',
    form: ONE_TEST_CONSTANT,
  },
  {
    name: "a constant read in a callback inside one test",
    source:
      'const LINES = [2, 3];\nit("totals", () => {\n  const orders = runs.map((run) => total(LINES, run));\n});',
    form: ONE_TEST_CONSTANT,
  },
  {
    name: "a constant read as a shorthand property in one test",
    source: 'const LINES = [2, 3];\ntest("totals", () => {\n  const order = total({ LINES });\n});',
    form: ONE_TEST_CONSTANT,
  },
  {
    name: "a constant one it.each test body reads",
    source:
      'const LINES = [2, 3];\nit.each([1, 2])("totals %d", (count) => {\n  const order = total(LINES, count);\n});',
    form: ONE_TEST_CONSTANT,
  },
  {
    name: "a constant two tests read",
    source:
      'const LINES = [2, 3];\nit("totals", () => {\n  const order = total(LINES);\n});\nit("counts", () => {\n  const lines = count(LINES);\n});',
    form: undefined,
  },
  {
    name: "a constant an it.each table reads",
    source:
      'const LINES = [2, 3];\nit.each(LINES)("totals %d", (line) => {\n  const order = total(line);\n});',
    form: undefined,
  },
  {
    name: "a constant a hook and one test read",
    source:
      'const LINES = [2, 3];\nbeforeEach(() => {\n  reset(LINES);\n});\nit("totals", () => {\n  const order = total(LINES);\n});',
    form: undefined,
  },
  {
    name: "a constant another module constant reads",
    source:
      'const LINES = [2, 3];\nconst ORDER = { LINES };\nit("totals", () => {\n  const order = total(LINES, ORDER);\n});',
    form: undefined,
  },
  {
    name: "a constant read in a test whose body is an expression",
    source: 'const LINES = [2, 3];\nit("totals", () => total(LINES));',
    form: undefined,
  },
  {
    name: "a constant no test reads",
    source: 'const LINES = [2, 3];\nit("totals", () => {\n  const order = total([2, 3]);\n});',
    form: undefined,
  },
  {
    name: "a property key and a member named like the constant in one test",
    source:
      'const total = 5;\nit("totals", () => {\n  const order = { total: 2 };\n  const sum = order.total;\n});',
    form: undefined,
  },
  {
    name: "an exported constant one test reads",
    source:
      'export const LINES = [2, 3];\nit("totals", () => {\n  const order = total(LINES);\n});',
    form: undefined,
  },
  {
    name: "a let one test reads",
    source: 'let LINES = [2, 3];\nit("totals", () => {\n  const order = total(LINES);\n});',
    form: undefined,
  },
  {
    name: "a declared constant one test reads",
    source:
      'declare const total: (lines: readonly number[]) => number;\nit("totals", () => {\n  const order = total([2, 3]);\n});',
    form: undefined,
  },
  {
    name: "a destructured constant one test reads",
    source: 'const { LINES } = ROWS;\nit("totals", () => {\n  const order = total(LINES);\n});',
    form: undefined,
  },
];

describe("findOneTestConstantForm", () => {
  it.each(CONSTANT_ROWS)("names $form.remedy.form for $name", async ({ source, form }) => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "constant.test.ts",
      source,
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = sourceFile.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isVariableStatement(statement));
    const [declaration] = statement.declarationList.declarations;
    assert.isDefined(declaration);
    const readReaders = createConstantReadLookup({ syntaxApi, sourceFile });

    const found = findOneTestConstantForm({ syntaxApi, node: declaration, readReaders });

    expect(found).toEqual(form);
  });

  it("reads the constant's readers through the lookup it is handed", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const declaredIn = syntaxApi.createSourceFile(
      "constant.test.ts",
      'const LINES = [2, 3];\nit("totals", () => {\n  const order = total(LINES);\n});',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const lookedUpIn = syntaxApi.createSourceFile(
      "shared.test.ts",
      'it("totals", () => {\n  const order = total(LINES);\n});\nit("counts", () => {\n  const lines = count(LINES);\n});',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = declaredIn.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isVariableStatement(statement));
    const [declaration] = statement.declarationList.declarations;
    assert.isDefined(declaration);
    const readReaders = createConstantReadLookup({ syntaxApi, sourceFile: lookedUpIn });

    const found = findOneTestConstantForm({ syntaxApi, node: declaration, readReaders });

    expect(found).toBeUndefined();
  });

  it("names no form for a constant declared inside a describe", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "constant.test.ts",
      'describe("orders", () => {\n  const LINES = [2, 3];\n  it("totals", () => {\n    const order = total(LINES);\n  });\n});',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = sourceFile.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isExpressionStatement(statement));
    assert(syntaxApi.isCallExpression(statement.expression));
    const [, callback] = statement.expression.arguments;
    assert.isDefined(callback);
    assert(syntaxApi.isArrowFunction(callback));
    assert(syntaxApi.isBlock(callback.body));
    const [inner] = callback.body.statements;
    assert.isDefined(inner);
    assert(syntaxApi.isVariableStatement(inner));
    const [declaration] = inner.declarationList.declarations;
    assert.isDefined(declaration);
    const readReaders = createConstantReadLookup({ syntaxApi, sourceFile });

    const found = findOneTestConstantForm({ syntaxApi, node: declaration, readReaders });

    expect(found).toBeUndefined();
  });

  it("names no form for a counted loop's constant at module level", async () => {
    const loaded = await loadParsePort({
      peers: defaultTypeScriptPeers({ installRoot: INSTALL_ROOT, installForm: "source" }),
    });
    assert(loaded.outcome === "ok");
    const { syntaxApi } = loaded.value;
    const sourceFile = syntaxApi.createSourceFile(
      "constant.test.ts",
      'for (const LINES = [2, 3]; ; ) {\n  it("totals", () => {\n    const order = total(LINES);\n  });\n}',
      syntaxApi.ScriptTarget.Latest,
      true,
    );
    const [statement] = sourceFile.statements;
    assert.isDefined(statement);
    assert(syntaxApi.isForStatement(statement));
    assert.isDefined(statement.initializer);
    assert(syntaxApi.isVariableDeclarationList(statement.initializer));
    const [declaration] = statement.initializer.declarations;
    assert.isDefined(declaration);
    const readReaders = createConstantReadLookup({ syntaxApi, sourceFile });

    const found = findOneTestConstantForm({ syntaxApi, node: declaration, readReaders });

    expect(found).toBeUndefined();
  });
});

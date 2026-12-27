import { assert, describe, expect, it } from "vitest";

import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { CALLED, COMPUTED_MEMBER } from "./member-path.ts";
import { mapValueToOwnOperation } from "./own-operations.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("mapValueToOwnOperation", () => {
  it.each([
    { name: "a function called itself", members: [], operation: "src/store.ts stores" },
    { name: "a member", members: ["createStore"], operation: "src/store.ts stores.createStore" },
    {
      name: "a member of a member",
      members: ["orders", "list"],
      operation: "src/store.ts stores.orders.list",
    },
    {
      name: "a member of a result",
      members: [CALLED, "read"],
      operation: "src/store.ts stores.read",
    },
    {
      name: "a member of what a member returned",
      members: ["createStore", CALLED, "read"],
      operation: "src/store.ts stores.createStore.read",
    },
    {
      name: "the end of a chain of calls",
      members: [CALLED, "where", CALLED, "where", CALLED, "run"],
      operation: "src/store.ts stores.run",
    },
    {
      name: "a member of a member of a result",
      members: [CALLED, "users", "list"],
      operation: "src/store.ts stores.users.list",
    },
    {
      name: "a member of a member at the end of a chain",
      members: [CALLED, "where", CALLED, "users", "list"],
      operation: "src/store.ts stores.users.list",
    },
    {
      name: "a function a member returned",
      members: [CALLED, "open", CALLED],
      operation: "src/store.ts stores.open",
    },
    { name: "an item of a result", members: [CALLED, "1"], operation: "src/store.ts stores.1" },
    {
      name: "a member of an item",
      members: [CALLED, "1", "read"],
      operation: "src/store.ts stores.read",
    },
    {
      name: "a member of a held item",
      members: ["1", "read"],
      operation: "src/store.ts stores.read",
    },
    {
      name: "a member of an item picked by a variable",
      members: [COMPUTED_MEMBER, "read"],
      operation: "src/store.ts stores.read",
    },
    {
      name: "a function a call returned",
      members: [CALLED, CALLED],
      operation: "src/store.ts stores",
    },
  ])("names $name by the file it comes from and the member called", ({ members, operation }) => {
    const paths = { store: "src/store.ts" };
    assert(areRepoPaths(paths));
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      'import { stores } from "./store.ts";',
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isImportDeclaration(statement));
    const { importClause } = statement;
    assert.isDefined(importClause);
    const { namedBindings } = importClause;
    assert.isDefined(namedBindings);
    assert(SYNTAX_API.isNamedImports(namedBindings));
    const [stores] = namedBindings.elements;
    assert.isDefined(stores);

    const named = mapValueToOwnOperation({
      syntaxApi: SYNTAX_API,
      findOwnFile: () => paths.store,
      traced: { node: stores, members },
    });

    expect(named).toBe(operation);
  });

  it.each([
    {
      text: 'stores;\nimport { stores } from "./store.ts";',
      operation: "src/store.ts stores.orders.list",
    },
    {
      text: 'local;\nimport { stores as local } from "./store.ts";',
      operation: "src/store.ts stores.orders.list",
    },
    {
      text: 'stores;\nimport stores from "./store.ts";',
      operation: "src/store.ts default.orders.list",
    },
    {
      text: 'local;\nimport { default as local } from "./store.ts";',
      operation: "src/store.ts default.orders.list",
    },
    {
      text: 'stores;\nimport * as stores from "./store.ts";',
      operation: "src/store.ts orders.list",
    },
    {
      text: 'stores;\nimport stores = require("./store.ts");',
      operation: "src/store.ts orders.list",
    },
  ])("names a member of what $text brings in by its exported name", ({ text, operation }) => {
    const paths = { store: "src/store.ts" };
    assert(areRepoPaths(paths));
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readDeclarations = sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source });
    const [declaration] = readDeclarations(statement.expression);
    assert.isDefined(declaration);

    const named = mapValueToOwnOperation({
      syntaxApi: SYNTAX_API,
      findOwnFile: () => paths.store,
      traced: { node: declaration, members: ["orders", "list"] },
    });

    expect(named).toBe(operation);
  });

  it.each([
    { text: 'import("./store.ts");' },
    { text: 'await require("./store.ts");' },
    { text: 'await vi.importActual("./store.ts");' },
    { text: 'jest.requireActual("./store.ts");' },
  ])("names a member of the module $text loads", ({ text }) => {
    const paths = { store: "src/store.ts" };
    assert(areRepoPaths(paths));
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const named = mapValueToOwnOperation({
      syntaxApi: SYNTAX_API,
      findOwnFile: () => paths.store,
      traced: { node: statement.expression, members: ["orders", "list"] },
    });

    expect(named).toBe("src/store.ts orders.list");
  });

  it.each([
    { text: 'load("./store.ts");', owner: "ours" as const },
    { text: 'vi.importMock("./store.ts");', owner: "ours" as const },
    { text: 'loader.importActual("./store.ts");', owner: "ours" as const },
    { text: "require(name);", owner: "ours" as const },
    { text: 'import("outside");', owner: "outside" as const },
  ])("names nothing for a member of $text", ({ text, owner }) => {
    const paths = { store: "src/store.ts" };
    assert(areRepoPaths(paths));
    const files = { ours: paths.store, outside: undefined };
    const source = SYNTAX_API.createSourceFile(
      "input.ts",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));

    const named = mapValueToOwnOperation({
      syntaxApi: SYNTAX_API,
      findOwnFile: () => files[owner],
      traced: { node: statement.expression, members: ["read"] },
    });

    expect(named).toBeUndefined();
  });
});

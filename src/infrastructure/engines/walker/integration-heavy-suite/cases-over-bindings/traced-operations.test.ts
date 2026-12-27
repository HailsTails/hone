import { assert, describe, expect, it, vi } from "vitest";

import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { sourceValueLookupOf } from "../../runner/pieces/source-bindings.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import type { OwnImports } from "./own-operations.ts";
import { createOperationsReader } from "./traced-operations.ts";
import { createValueSources } from "./value-sources.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

describe("createOperationsReader", () => {
  it.each([
    {
      name: "a named import",
      text: 'createStore;\nimport { createStore } from "./store.ts";',
      operation: "src/store.ts createStore",
    },
    {
      name: "a default import",
      text: 'openStore;\nimport openStore from "./store.ts";',
      operation: "src/store.ts default",
    },
    {
      name: "a namespace's member",
      text: 'stores.createStore;\nimport * as stores from "./store.ts";',
      operation: "src/store.ts createStore",
    },
    {
      name: "a module loaded with import()",
      text: 'stores.createStore;\nconst stores = await import("./store.ts");',
      operation: "src/store.ts createStore",
    },
    {
      name: "a module loaded with require",
      text: 'stores.createStore;\nconst stores = require("./store.ts");',
      operation: "src/store.ts createStore",
    },
    {
      name: "what one of ours returned",
      text: 'store.read;\nimport { createStore } from "./store.ts";\nconst store = createStore();',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "an instance of a class of ours",
      text: 'store.read;\nimport { createStore } from "./store.ts";\nconst store = new createStore();',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a renamed member",
      text: 'find;\nimport { createStore } from "./store.ts";\nconst { read: find } = await createStore();',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "the first of a pair",
      text: 'first;\nimport { createStore } from "./store.ts";\nconst [first, second] = createStore();',
      operation: "src/store.ts createStore.0",
    },
    {
      name: "the second of a pair",
      text: 'second;\nimport { createStore } from "./store.ts";\nconst [first, second] = createStore();',
      operation: "src/store.ts createStore.1",
    },
    {
      name: "a member of the rest of an object",
      text: 'store.read;\nimport { createStore } from "./store.ts";\nconst { ...store } = createStore();',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "an item of the rest of a list",
      text: 'others[0];\nimport { createStore } from "./store.ts";\nconst [first, ...others] = createStore();',
      operation: "src/store.ts createStore.1",
    },
    {
      name: "a member a local helper returned in an object",
      text: 'store.read;\nimport { createStore } from "./store.ts";\nconst setup = () => ({ store: createStore() });\nconst { store } = setup();',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a member a helper declared as a function returned",
      text: 'setup().store.read;\nimport { createStore } from "./store.ts";\nfunction setup() { const store = createStore(); return { store }; }',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a helper held in an object",
      text: 'make.store().read;\nimport { createStore } from "./store.ts";\nconst make = { store() { return createStore(); } };',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a member of a context object",
      text: 'context.store.read;\nimport { createStore } from "./store.ts";\nconst context = { store: createStore() };',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a member of an object spread into another",
      text: 'context.store.read;\nimport { createStore } from "./store.ts";\nconst base = { store: createStore() };\nconst context = { ...base, name: "x" };',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "the later of two members with one name",
      text: 'context.store.read;\nimport { createStore } from "./store.ts";\nimport { openStore } from "./store.ts";\nconst context = { store: createStore(), store: openStore() };',
      operation: "src/store.ts openStore.read",
    },
    {
      name: "an item of a list",
      text: 'stores[1].read;\nimport { createStore } from "./store.ts";\nconst stores = [other, createStore()];',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a value awaited with Promise.all",
      text: 'second.read;\nimport { createStore } from "./store.ts";\nconst [first, second] = await Promise.all([other(), createStore()]);',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a value set on a local object",
      text: 'context.store.read;\nimport { createStore } from "./store.ts";\nconst context = {};\ncontext.store = createStore();',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a value built by the object it is set on",
      text: 'context.store.read;\nimport { createStore } from "./store.ts";\nconst context = { make: () => createStore() };\ncontext.store = context.make();',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a variable assigned through a pattern",
      text: 'store.read;\nimport { createStore } from "./store.ts";\nlet store;\n({ store } = { store: createStore() });',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "the second value a variable is given",
      text: 'store.read;\nimport { createStore } from "./store.ts";\nlet store;\nstore = other();\nstore = createStore();',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "the second value a helper returns",
      text: 'setup().read;\nimport { createStore } from "./store.ts";\nfunction setup() { if (cached) return cached; return createStore(); }',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a value from a helper that calls itself",
      text: 'poll().read;\nimport { createStore } from "./store.ts";\nconst poll = () => { if (busy) return poll(); return createStore(); };',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a helper written as a function expression",
      text: 'setup().read;\nimport { createStore } from "./store.ts";\nconst setup = function () { return createStore(); };',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a value built when none is cached",
      text: 'setup().read;\nimport { createStore } from "./store.ts";\nconst setup = () => cached ?? createStore();',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "either side of a condition",
      text: '(inMemory ? other() : createStore()).read;\nimport { createStore } from "./store.ts";',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a value returned as it is assigned",
      text: 'setup().read;\nimport { createStore } from "./store.ts";\nconst setup = () => { return (cached = createStore()); };',
      operation: "src/store.ts createStore.read",
    },
    {
      name: "a value chosen from itself again and again",
      text: 'l.read;\nimport { createStore } from "./store.ts";\nconst a = createStore();\nconst b = ready ? a : a;\nconst c = ready ? b : b;\nconst d = ready ? c : c;\nconst e = ready ? d : d;\nconst f = ready ? e : e;\nconst g = ready ? f : f;\nconst h = ready ? g : g;\nconst i = ready ? h : h;\nconst j = ready ? i : i;\nconst k = ready ? j : j;\nconst l = ready ? k : k;',
      operation: "src/store.ts createStore.read",
    },
  ])("follows $name to the operation of ours it came from", ({ text, operation }) => {
    const paths = { store: "src/store.ts" };
    assert(areRepoPaths(paths));
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const sources = createValueSources({
      syntaxApi: SYNTAX_API,
      sourceFile: source,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    const readOperations = createOperationsReader({
      syntaxApi: SYNTAX_API,
      sources,
      findOwnFile: () => paths.store,
    });

    const traced = readOperations(statement.expression);

    expect(traced).toEqual([operation]);
  });

  it.each([
    {
      name: "a member assigned under another name",
      text: 'context.clock.read;\nimport { createStore } from "./store.ts";\nconst context = {};\ncontext.store = createStore();',
    },
    { name: "a value that names itself", text: "store.read;\nconst store = store.next();" },
    {
      name: "an item of a list given to another member of Promise",
      text: 'read[0];\nimport { createStore } from "./store.ts";\nconst read = Promise.race([createStore()]);',
    },
    {
      name: "an item of a list given to something else named all",
      text: 'read[0];\nimport { createStore } from "./store.ts";\nconst read = other.all([createStore()]);',
    },
    { name: "a variable that walks its own members", text: "node.read;\nlet node = node.next;" },
    { name: "a helper that only calls itself", text: "poll().read;\nconst poll = () => poll();" },
    {
      name: "two helpers that call each other",
      text: "poll().read;\nconst poll = () => retry();\nconst retry = () => poll();",
    },
    {
      name: "an outside value built in steps",
      text: 'query.run;\nlet query = external("orders");\nquery = query.a(1);\nquery = query.b(1);\nquery = query.c(1);\nquery = query.d(1);\nquery = query.e(1);\nquery = query.f(1);\nquery = query.g(1);\nquery = query.h(1);\nquery = query.i(1);',
    },
    {
      name: "a helper that drops the first of its own items",
      text: "drop()[0];\nconst drop = () => { const [first, ...rest] = drop(); return rest; };",
    },
    {
      name: "a file given to something other than require",
      text: 'stores.createStore;\nconst stores = other("./store.ts");',
    },
    { name: "a parameter", text: "((store) => store)(other).read;" },
    {
      name: "a member of a function of the test's own",
      text: "read.calls;\nconst read = () => 1;",
    },
  ])("follows $name to nothing", ({ text }) => {
    const paths = { store: "src/store.ts" };
    assert(areRepoPaths(paths));
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const sources = createValueSources({
      syntaxApi: SYNTAX_API,
      sourceFile: source,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    const readOperations = createOperationsReader({
      syntaxApi: SYNTAX_API,
      sources,
      findOwnFile: () => paths.store,
    });

    const traced = readOperations(statement.expression);

    expect(traced).toEqual([]);
  });

  it.each([
    {
      name: "both sides of a condition, one further away than the other",
      text: 'store.read;\nimport { createSql, createMemory } from "./store.ts";\nconst sqlStore = () => createSql();\nconst store = ready ? sqlStore() : createMemory();',
      operations: ["src/store.ts createMemory.read", "src/store.ts createSql.read"],
    },
    {
      name: "a variable given a value of ours twice",
      text: 'store.read;\nimport { createSql, createMemory } from "./store.ts";\nlet store;\nstore = createSql();\nstore = createMemory();',
      operations: ["src/store.ts createSql.read", "src/store.ts createMemory.read"],
    },
    {
      name: "two functions of one namespace",
      text: '(ready ? stores.createSql() : stores.createMemory()).read;\nimport * as stores from "./store.ts";',
      operations: ["src/store.ts createSql.read", "src/store.ts createMemory.read"],
    },
    {
      name: "two members of one object, equally near",
      text: '(ready ? api.users : api.orders).list;\nimport { api } from "./store.ts";',
      operations: ["src/store.ts api.users.list", "src/store.ts api.orders.list"],
    },
    {
      name: "two members of one object, one further away than the other",
      text: 'session.read;\nimport { auth } from "./store.ts";\nlet session;\nsession = auth.loginAdmin();\nconst guest = auth.loginGuest();\nsession = guest;',
      operations: ["src/store.ts auth.loginAdmin.read", "src/store.ts auth.loginGuest.read"],
    },
    {
      name: "two members of a default import, one further away than the other",
      text: 'session.read;\nimport auth from "./store.ts";\nconst guest = auth.loginGuest();\nconst session = ready ? auth.loginAdmin() : guest;',
      operations: ["src/store.ts default.loginAdmin.read", "src/store.ts default.loginGuest.read"],
    },
    {
      name: "a query of ours built in steps",
      text: 'query.run;\nimport { orders } from "./store.ts";\nlet query = orders();\nquery = query.where(1);\nquery = query.sort(1);',
      operations: ["src/store.ts orders.run"],
    },
    {
      name: "two members of an item of ours that walks to its own next one",
      text: '(ready ? node.left : node.right).read;\nimport { head } from "./store.ts";\nlet node = head;\nnode = node.next;',
      operations: ["src/store.ts head.left.read", "src/store.ts head.right.read"],
    },
    {
      name: "an item of ours that walks to its own next one",
      text: 'node.read;\nimport { head } from "./store.ts";\nlet node = head;\nnode = node.next;',
      operations: ["src/store.ts head.read"],
    },
  ])("follows $name to $operations", ({ text, operations }) => {
    const paths = { store: "src/store.ts" };
    assert(areRepoPaths(paths));
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const readOperations = createOperationsReader({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({
        syntaxApi: SYNTAX_API,
        sourceFile: source,
        readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
      }),
      findOwnFile: () => paths.store,
    });

    const traced = readOperations(statement.expression);

    expect(traced).toEqual(operations);
  });

  it("follows nothing into a package that is not ours", () => {
    const text = 'load;\nimport { load } from "outside";';
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [statement] = source.statements;
    assert.isDefined(statement);
    assert(SYNTAX_API.isExpressionStatement(statement));
    const sources = createValueSources({
      syntaxApi: SYNTAX_API,
      sourceFile: source,
      readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
    });

    const readOperations = createOperationsReader({
      syntaxApi: SYNTAX_API,
      sources,
      findOwnFile: () => undefined,
    });

    const traced = readOperations(statement.expression);

    expect(traced).toEqual([]);
  });

  it("answers one call the same whichever call it answered before", () => {
    const paths = { store: "src/store.ts" };
    assert(areRepoPaths(paths));
    const text =
      'store.read;\nmemoryStore().read;\nimport { createSql, createMemory } from "./store.ts";\nconst sqlStore = () => createSql();\nconst memoryStore = () => createMemory();\nconst store = ready ? sqlStore() : memoryStore();';
    const source = SYNTAX_API.createSourceFile(
      "input.tsx",
      text,
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );
    const [either, memory] = source.statements;
    assert.isDefined(either);
    assert.isDefined(memory);
    assert(SYNTAX_API.isExpressionStatement(either));
    assert(SYNTAX_API.isExpressionStatement(memory));
    const readOperations = createOperationsReader({
      syntaxApi: SYNTAX_API,
      sources: createValueSources({
        syntaxApi: SYNTAX_API,
        sourceFile: source,
        readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
      }),
      findOwnFile: () => paths.store,
    });

    const before = readOperations(either.expression);
    const between = readOperations(memory.expression);
    const after = readOperations(either.expression);

    expect(before).toEqual(["src/store.ts createSql.read", "src/store.ts createMemory.read"]);
    expect(between).toEqual(["src/store.ts createMemory.read"]);
    expect(after).toEqual(before);
  });

  it.each([{ owner: "ours" as const }, { owner: "outside" as const }])(
    "asks once who owns an import that is $owner, however many calls reach it",
    ({ owner }) => {
      const paths = { store: "src/store.ts" };
      assert(areRepoPaths(paths));
      const files = { ours: paths.store, outside: undefined };
      const text =
        'store.read;\nstore.read;\nimport { createStore } from "./store.ts";\nconst store = createStore();';
      const source = SYNTAX_API.createSourceFile(
        "input.tsx",
        text,
        SYNTAX_API.ScriptTarget.Latest,
        true,
      );
      const [first, second] = source.statements;
      assert.isDefined(first);
      assert.isDefined(second);
      assert(SYNTAX_API.isExpressionStatement(first));
      assert(SYNTAX_API.isExpressionStatement(second));
      const findOwnFile = vi.fn<OwnImports["findOwnFile"]>().mockReturnValue(files[owner]);
      const readOperations = createOperationsReader({
        syntaxApi: SYNTAX_API,
        sources: createValueSources({
          syntaxApi: SYNTAX_API,
          sourceFile: source,
          readDeclarations: sourceValueLookupOf({ syntaxApi: SYNTAX_API, sourceFile: source }),
        }),
        findOwnFile,
      });

      const answers = [readOperations(first.expression), readOperations(second.expression)];

      expect(answers[1]).toEqual(answers[0]);
      expect(findOwnFile).toHaveBeenCalledExactlyOnceWith({ specifier: "./store.ts" });
    },
  );
});

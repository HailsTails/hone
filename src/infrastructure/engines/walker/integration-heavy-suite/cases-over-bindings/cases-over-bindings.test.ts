import { assert, describe, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { observeWalkerFile } from "../../runner/observe-walker-file.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./cases-over-bindings.ts";

const PARSED = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const BINDING: CheckBinding = {
  address: "integration-heavy-suite#cases-over-bindings",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/cases-over-bindings",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "cases-over-bindings.ts" },
};

describe("cases-over-bindings", () => {
  it("reports a file with more cases than operations of ours, with both counts", () => {
    assert(PARSED.outcome === "ok");
    const paths = { suite: "src/orders.integration.test.ts", store: "src/store.ts" };
    assert(areRepoPaths(paths));
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [paths.suite, paths.store],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: PARSED.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source =
      'import { createStore } from "./store.ts";\nlet store;\nbeforeAll(() => {\n  store = createStore();\n});\nit.each([1, 2, 3])("reads", () => {\n  store.read();\n});\n';

    const observed = observeWalkerFile({
      file: { file: paths.suite, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: "/install/cases.ts", bindings: [BINDING], check: prepared.value }],
      parse: PARSED.value,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        applicable: [BINDING.address],
        inapplicable: [],
        nativeExceptions: [],
        hits: [
          {
            file: paths.suite,
            check: BINDING.address,
            anchor: { line: 1, column: 0 },
            snippet: "test cases: 3, operations of our own code called: 2",
          },
        ],
      },
    });
  });

  it.each([
    { name: "one case that calls nothing of ours", source: 'it("reads", work);\n', hits: 1 },
    { name: "a file with no cases", source: "work();\n", hits: 0 },
    {
      name: "one case that calls an operation of ours",
      source: 'import { read } from "./store.ts";\nit("reads", () => read());\n',
      hits: 0,
    },
    {
      name: "one function imported under two names",
      source:
        'import { read as first, read as second } from "./store.ts";\nit("reads", () => first());\nit("reads again", () => second());\n',
      hits: 1,
    },
    {
      name: "one function imported by name, in a namespace and with import()",
      source:
        'import { read } from "./store.ts";\nimport * as store from "./store.ts";\nit("reads", () => read());\nit("reads again", () => store.read());\nit("loads", async () => (await import("./store.ts")).read());\n',
      hits: 1,
    },
    {
      name: "one function loaded past a mock and one from an import assignment",
      source:
        'import store = require("./store.ts");\nit("reads", async () => {\n  const { read } = await vi.importActual<typeof import("./store.ts")>("./store.ts");\n  read();\n});\nit("writes", () => store.write());\n',
      hits: 0,
    },
    {
      name: "two functions of one name from two files",
      source:
        'import { read } from "./store.ts";\nimport { read as readClock } from "./clock.ts";\nit("reads", () => read());\nit("reads the clock", () => readClock());\n',
      hits: 0,
    },
    {
      name: "as many cases as operations",
      source:
        'import { read, write } from "./store.ts";\nit("reads", () => read());\nit("writes", () => write());\n',
      hits: 0,
    },
    {
      name: "functions imported from a test file",
      source:
        'import { read, write } from "./double.test.ts";\nit("reads", () => read());\nit("writes", () => write());\n',
      hits: 1,
    },
    {
      name: "a store a local helper builds",
      source:
        'import { createStore } from "./store.ts";\nconst setup = () => ({ store: createStore() });\nit("reads", () => {\n  const { store } = setup();\n  store.read();\n});\nit("writes", () => {\n  const { store } = setup();\n  store.write();\n});\n',
      hits: 0,
    },
    {
      name: "a store a hook sets on the test context",
      source:
        'import { createStore } from "./store.ts";\nbeforeEach((context) => {\n  context.store = createStore();\n});\nit("reads", ({ store }) => store.read());\nit("writes", (context) => context.store.write());\n',
      hits: 0,
    },
    {
      name: "each member of a pair",
      source:
        'import { createStore } from "./store.ts";\nconst [first, second] = createStore();\nit("reads", () => first());\nit("writes", () => second());\nit("opens", () => createStore());\n',
      hits: 0,
    },
    {
      name: "one member called on several items of a list",
      source:
        'import { createUsers } from "./store.ts";\nconst [first, second, third] = createUsers();\nit("reads", () => first.read());\nit("reads again", () => second.read());\nit("reads once more", () => third.read());\n',
      hits: 1,
    },
    {
      name: "one member called at the end of longer and longer chains",
      source:
        'import { createQuery } from "./store.ts";\nit("runs", () => createQuery().run());\nit("filters", () => createQuery().where(1).run());\nit("filters twice", () => createQuery().where(1).where(2).run());\nit("filters more", () => createQuery().where(1).where(2).where(3).run());\n',
      hits: 1,
    },
    {
      name: "one member of several parts of what one function returned",
      source:
        'import { createApi } from "./store.ts";\nconst api = createApi();\nit("lists users", () => api.users.list());\nit("lists orders", () => api.orders.list());\nit("reads a user", () => api.users.get());\nit("reads an order", () => api.orders.get());\n',
      hits: 0,
    },
    {
      name: "a store from either of two functions, called before the other store",
      source:
        'import { createSql, createMemory } from "./store.ts";\nconst sqlStore = () => createSql();\nconst memoryStore = () => createMemory();\nconst store = ready ? sqlStore() : memoryStore();\nit("a", () => store.read());\nit("b", () => memoryStore().read());\nit("c", () => store.read(1));\nit("d", () => memoryStore().read(1));\n',
      hits: 0,
    },
    {
      name: "a store from either of two functions, called after the other store",
      source:
        'import { createSql, createMemory } from "./store.ts";\nconst sqlStore = () => createSql();\nconst memoryStore = () => createMemory();\nconst store = ready ? sqlStore() : memoryStore();\nit("b", () => memoryStore().read());\nit("a", () => store.read());\nit("c", () => store.read(1));\nit("d", () => memoryStore().read(1));\n',
      hits: 0,
    },
    {
      name: "a value of ours given to another variable",
      source:
        'import { createStore } from "./store.ts";\nlet store;\nlet clock;\nstore = createStore();\nclock = other();\nit("reads", () => clock.read());\nit("writes", () => clock.write());\n',
      hits: 1,
    },
  ])("finds $hits for $name", ({ source, hits }) => {
    assert(PARSED.outcome === "ok");
    const paths = {
      suite: "src/orders.integration.test.ts",
      store: "src/store.ts",
      clock: "src/clock.ts",
      double: "src/double.test.ts",
    };
    assert(areRepoPaths(paths));
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [paths.suite, paths.store, paths.clock, paths.double],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: PARSED.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");

    const observed = observeWalkerFile({
      file: { file: paths.suite, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: "/install/cases.ts", bindings: [BINDING], check: prepared.value }],
      parse: PARSED.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toHaveLength(hits);
  });

  it("leaves a unit test out", () => {
    assert(PARSED.outcome === "ok");
    const paths = { suite: "src/orders.test.ts" };
    assert(areRepoPaths(paths));
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [paths.suite],
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts: {} }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: PARSED.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = 'it("reads", work);\nit("writes", work);\n';

    const observed = observeWalkerFile({
      file: { file: paths.suite, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: "/install/cases.ts", bindings: [BINDING], check: prepared.value }],
      parse: PARSED.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toEqual([]);
  });

  it.each([
    { name: "through a path alias", specifier: "#store", hits: 0 },
    { name: "from a package of ours in an unchecked folder", specifier: "@acme/client", hits: 0 },
    { name: "from an unchecked test file", specifier: "./made/client.test", hits: 1 },
    { name: "from an outside package", specifier: "outside", hits: 1 },
  ])("finds $hits when two operations are imported $name", ({ specifier, hits }) => {
    assert(PARSED.outcome === "ok");
    const paths = {
      suite: "src/orders.integration.test.ts",
      store: "src/store.ts",
      options: "tsconfig.json",
      root: "package.json",
      client: "src/made/package.json",
      double: "src/made/client.test.ts",
    };
    assert(areRepoPaths(paths));
    const prepared = check.createPreparedCheck({
      bindings: [BINDING],
      repository: {
        files: [paths.suite, paths.store, paths.options, paths.root],
        readPresence: () => "present",
        disk: textsDisk({
          root: "/repo",
          texts: {
            "tsconfig.json": '{"compilerOptions":{"paths":{"#store":["./src/store.ts"]}}}',
            "src/store.ts": "export const read = () => 1;",
            "package.json": '{ "workspaces": ["src/*"] }',
            "src/made/package.json": '{ "name": "@acme/client" }',
          },
        }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      uncheckedFiles: [paths.client, paths.double],
      syntaxApi: PARSED.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const source = `import { read, write } from "${specifier}";\nit("reads", () => read());\nit("writes", () => write());\n`;

    const observed = observeWalkerFile({
      file: { file: paths.suite, readText: () => ({ outcome: "ok", value: source }) },
      pieces: [{ modulePath: "/install/cases.ts", bindings: [BINDING], check: prepared.value }],
      parse: PARSED.value,
      escapes: [],
    });

    assert(observed.outcome === "ok");
    expect(observed.value.hits).toHaveLength(hits);
  });
});

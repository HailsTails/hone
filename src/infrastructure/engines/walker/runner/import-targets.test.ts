import { assert, expect, it } from "vitest";

import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import type { ImportForm } from "../../../../domain/runner/written-import-types.ts";
import { everyOk } from "../../../../domain/settings/every-ok.ts";
import { createResolvedModuleReader } from "./import-targets.ts";
import { textsDisk } from "./pieces/walker-disk.ts";
import type { WalkerRepository } from "./pieces/walker-piece.ts";
import { defaultTypeScriptModules } from "./toolchain/typescript-parse.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

it.each<{
  readonly name: string;
  readonly importer: "src/domain/order.js" | "packages/app/src/domain/order.js";
  readonly tracked: readonly "tsconfig.json"[];
  readonly specifier: string;
  readonly form: "import-from" | "require-call";
  readonly texts: Readonly<Record<string, string>>;
  readonly links: Readonly<Record<string, string>>;
  readonly resolved: { readonly resolved: string; readonly file?: string };
}>([
  {
    name: "an alias under the importing file's governing tsconfig",
    importer: "src/domain/order.js",
    tracked: ["tsconfig.json"],
    specifier: "#infrastructure/orders-file.ts",
    form: "import-from",
    texts: {
      "tsconfig.json":
        '{ "compilerOptions": { "module": "nodenext", "allowImportingTsExtensions": true, "paths": { "#infrastructure/*": ["./src/infrastructure/*"] } } }',
      "src/infrastructure/orders-file.ts": "export const readOrders = 1;\n",
    },
    links: {},
    resolved: { resolved: "file", file: "src/infrastructure/orders-file.ts" },
  },
  {
    name: "a # import through package.json where no tsconfig governs, under TypeScript's default options",
    importer: "src/domain/order.js",
    tracked: [],
    specifier: "#orders",
    form: "import-from",
    texts: {
      "package.json":
        '{ "name": "app", "imports": { "#orders": "./src/infrastructure/orders.js" } }',
      "src/infrastructure/orders.js": "export const orders = 1;\n",
    },
    links: {},
    resolved: { resolved: "file", file: "src/infrastructure/orders.js" },
  },
  {
    name: "a linked workspace package, at its real source file",
    importer: "packages/app/src/domain/order.js",
    tracked: [],
    specifier: "@acme/core/domain/a",
    form: "import-from",
    texts: {
      "packages/app/package.json": '{ "name": "app" }',
      "packages/core/package.json": '{ "name": "@acme/core", "exports": { "./*": "./src/*.js" } }',
      "packages/core/src/domain/a.js": "export const a = 1;\n",
    },
    links: { "packages/app/node_modules/@acme/core": "packages/core" },
    resolved: { resolved: "file", file: "packages/core/src/domain/a.js" },
  },
  {
    name: "a static import in an ES module package, under its import condition",
    importer: "src/domain/order.js",
    tracked: [],
    specifier: "#store",
    form: "import-from",
    texts: {
      "package.json":
        '{ "name": "app", "type": "module", "imports": { "#store": { "import": "./src/infra/store.js", "default": "./src/domain/store.js" } } }',
      "src/infra/store.js": "export const store = 1;\n",
      "src/domain/store.js": "export const store = 1;\n",
    },
    links: {},
    resolved: { resolved: "file", file: "src/infra/store.js" },
  },
  {
    name: "a require in an ES module package, under its default condition",
    importer: "src/domain/order.js",
    tracked: [],
    specifier: "#store",
    form: "require-call",
    texts: {
      "package.json":
        '{ "name": "app", "type": "module", "imports": { "#store": { "import": "./src/infra/store.js", "default": "./src/domain/store.js" } } }',
      "src/infra/store.js": "export const store = 1;\n",
      "src/domain/store.js": "export const store = 1;\n",
    },
    links: {},
    resolved: { resolved: "file", file: "src/domain/store.js" },
  },
  {
    name: "a specifier nothing answers, as unresolved",
    importer: "src/domain/order.js",
    tracked: [],
    specifier: "@acme/missing",
    form: "import-from",
    texts: { "package.json": '{ "name": "app" }' },
    links: {},
    resolved: { resolved: "none" },
  },
])("resolves $name", ({ importer, tracked, specifier, form, texts, links, resolved }) => {
  const importerPath = createRepoPath(importer);
  const trackedPaths = everyOk({ entries: tracked, resolve: createRepoPath });
  assert(importerPath.outcome === "ok");
  assert(trackedPaths.outcome === "ok");
  const file = importerPath.value;
  const readResolvedModule = createResolvedModuleReader({
    repository: {
      files: [file, ...trackedPaths.value],
      readPresence: () => "present",
      disk: textsDisk({ root: "/repo", texts, links }),
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    syntaxApi: SYNTAX_API,
  });

  const read = readResolvedModule({ file, specifier, form });

  expect(read).toEqual(resolved);
});

it.each<{
  readonly form: ImportForm["form"];
  readonly inModule: string;
  readonly inCommonJs: string;
}>([
  { form: "import-from", inModule: "src/infra/store.js", inCommonJs: "src/domain/store.js" },
  { form: "export-from", inModule: "src/infra/store.js", inCommonJs: "src/domain/store.js" },
  { form: "side-effect-import", inModule: "src/infra/store.js", inCommonJs: "src/domain/store.js" },
  { form: "import-type", inModule: "src/infra/store.js", inCommonJs: "src/domain/store.js" },
  { form: "module-mock", inModule: "src/infra/store.js", inCommonJs: "src/domain/store.js" },
  { form: "import-call", inModule: "src/infra/store.js", inCommonJs: "src/infra/store.js" },
  { form: "require-call", inModule: "src/domain/store.js", inCommonJs: "src/domain/store.js" },
  { form: "import-equals", inModule: "src/domain/store.js", inCommonJs: "src/domain/store.js" },
])(
  "resolves a $form site in an ES module and a CommonJS package by its own mode",
  ({ form, inModule, inCommonJs }) => {
    const paths = { order: "src/domain/order.js", tsconfig: "tsconfig.json" };
    assert(areRepoPaths(paths));
    const { order, tsconfig } = paths;
    const repository: Omit<WalkerRepository, "disk"> = {
      files: [order, tsconfig],
      readPresence: () => "present",
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    };
    const store = {
      "tsconfig.json": '{ "compilerOptions": { "module": "nodenext" } }',
      "src/infra/store.js": "export const store = 1;\n",
      "src/domain/store.js": "export const store = 1;\n",
    };
    const readInModule = createResolvedModuleReader({
      repository: {
        ...repository,
        disk: textsDisk({
          root: "/repo",
          texts: {
            ...store,
            "package.json":
              '{ "type": "module", "imports": { "#store": { "import": "./src/infra/store.js", "default": "./src/domain/store.js" } } }',
          },
        }),
      },
      syntaxApi: SYNTAX_API,
    });
    const readInCommonJs = createResolvedModuleReader({
      repository: {
        ...repository,
        disk: textsDisk({
          root: "/repo",
          texts: {
            ...store,
            "package.json":
              '{ "type": "commonjs", "imports": { "#store": { "import": "./src/infra/store.js", "default": "./src/domain/store.js" } } }',
          },
        }),
      },
      syntaxApi: SYNTAX_API,
    });

    const module = readInModule({ file: order, specifier: "#store", form });
    const commonJs = readInCommonJs({ file: order, specifier: "#store", form });

    expect([module, commonJs]).toEqual([
      { resolved: "file", file: inModule },
      { resolved: "file", file: inCommonJs },
    ]);
  },
);

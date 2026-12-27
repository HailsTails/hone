import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import {
  createImportSpecifierSites,
  createWrittenImportsReader,
  mapNodeToImportedNames,
  mapNodeToWrittenImports,
} from "./import-specifier-sites.ts";
import { defaultTypeScriptModules } from "./toolchain/typescript-parse.ts";
import { createParsePort } from "./toolchain/typescript-toolchain.ts";

const { default: syntaxApi } = await defaultTypeScriptModules.typescript();

const SCRIPT = "acme/engines/eslint/debug-call/console-call/draft.ts";

describe("createImportSpecifierSites", () => {
  it.each([
    {
      name: "an import, an export of everything and a type-only export",
      text: 'import { names } from "./names.ts";\nexport * from "./helpers/names.ts";\nexport type { Names } from "./types.ts";\n',
      sites: [
        { site: "literal", text: "./names.ts", start: 23, end: 33, line: 1 },
        { site: "literal", text: "./helpers/names.ts", start: 51, end: 69, line: 2 },
        { site: "literal", text: "./types.ts", start: 100, end: 110, line: 3 },
      ],
    },
    {
      name: "a dynamic import written as a template with no substitution",
      text: "const later = import(`./helpers/names.ts`);\n",
      sites: [{ site: "literal", text: "./helpers/names.ts", start: 22, end: 40, line: 1 }],
    },
    {
      name: "a side-effect import, a literal dynamic import and an import type",
      text: 'import "./a.ts";\nconst later = import("./b.ts");\ntype Names = typeof import("./c.ts");\n',
      sites: [
        { site: "literal", text: "./a.ts", start: 8, end: 14, line: 1 },
        { site: "literal", text: "./b.ts", start: 39, end: 45, line: 2 },
        { site: "literal", text: "./c.ts", start: 77, end: 83, line: 3 },
      ],
    },
    {
      name: "an import-equals require and a require call",
      text: "import names = require(\"./a.ts\");\nconst more = require('./b.ts');\n",
      sites: [
        { site: "literal", text: "./a.ts", start: 24, end: 30, line: 1 },
        { site: "literal", text: "./b.ts", start: 56, end: 62, line: 2 },
      ],
    },
    {
      name: "vi.mock, vi.doMock and vi.unmock",
      text: 'vi.mock("./a.ts");\nvi.doMock("./b.ts", () => ({}));\nvi.unmock("./c.ts");\n',
      sites: [
        { site: "literal", text: "./a.ts", start: 9, end: 15, line: 1 },
        { site: "literal", text: "./b.ts", start: 30, end: 36, line: 2 },
        { site: "literal", text: "./c.ts", start: 63, end: 69, line: 3 },
      ],
    },
    {
      name: "vi.importActual, vi.importMock, jest.requireActual and jest.mock",
      text: 'await vi.importActual("./a.ts");\nawait vi.importMock("./b.ts");\njest.requireActual("./c.ts");\njest.mock("./d.ts");\n',
      sites: [
        { site: "literal", text: "./a.ts", start: 23, end: 29, line: 1 },
        { site: "literal", text: "./b.ts", start: 54, end: 60, line: 2 },
        { site: "literal", text: "./c.ts", start: 84, end: 90, line: 3 },
        { site: "literal", text: "./d.ts", start: 105, end: 111, line: 4 },
      ],
    },
    {
      name: "vi.mock given the module as an import, once",
      text: 'vi.mock(import("./a.ts"));\n',
      sites: [{ site: "literal", text: "./a.ts", start: 16, end: 22, line: 1 }],
    },
    {
      name: "a package import",
      text: 'import { z } from "zod";\n',
      sites: [{ site: "literal", text: "zod", start: 19, end: 22, line: 1 }],
    },
    {
      name: "no comment or string that looks like an import",
      text: '// import "./a.ts";\nconst path = "./a.ts";\n',
      sites: [],
    },
  ] as const)("finds each literal module specifier a script writes: $name", ({ text, sites }) => {
    const script = createRepoPath(SCRIPT);
    assert(script.outcome === "ok");
    const readSites = createImportSpecifierSites({ parse: createParsePort({ syntaxApi }) });

    const found = readSites({ file: script.value, text });

    expect(found).toStrictEqual(sites);
  });

  it.each([
    {
      name: "a computed dynamic import",
      text: "const module = await import(name);\n",
      written: "name",
      line: 1,
    },
    {
      name: "a computed require",
      text: "\nconst names = require(name);\n",
      written: "name",
      line: 2,
    },
    {
      name: "a mock path with a substitution",
      text: "vi.mock(`./${name}`);\n",
      written: "`./${name}`",
      line: 1,
    },
  ])("names the line and source text of $name as a computed site", ({ text, written, line }) => {
    const script = createRepoPath(SCRIPT);
    assert(script.outcome === "ok");
    const readSites = createImportSpecifierSites({ parse: createParsePort({ syntaxApi }) });

    const found = readSites({ file: script.value, text });

    expect(found).toStrictEqual([{ site: "computed", text: written, line }]);
  });

  it("finds no sites in a file that is not a script", () => {
    const dataFile = createRepoPath("acme/engines/eslint/debug-call/console-call/data.json");
    assert(dataFile.outcome === "ok");
    const readSites = createImportSpecifierSites({ parse: createParsePort({ syntaxApi }) });

    const found = readSites({
      file: dataFile.value,
      text: '{ "import": "./gone.ts" }\n',
    });

    expect(found).toStrictEqual([]);
  });
});

describe("createWrittenImportsReader", () => {
  it("keeps static, dynamic and type imports in source order", () => {
    const readWrittenImports = createWrittenImportsReader({
      parse: createParsePort({ syntaxApi }),
    });
    const text =
      'import "a";\nconst loaded = import("b");\nexport type { Port } from "c";\nrequire(localModule);';

    const written = readWrittenImports({ file: SCRIPT, text });

    expect(written).toStrictEqual([
      {
        form: "side-effect-import",
        position: 7,
        specifier: { site: "literal", text: "a", start: 8, end: 9, line: 1 },
      },
      {
        form: "import-call",
        position: 34,
        specifier: { site: "literal", text: "b", start: 35, end: 36, line: 2 },
      },
      {
        form: "export-from",
        binding: "type-only",
        position: 66,
        specifier: { site: "literal", text: "c", start: 67, end: 68, line: 3 },
      },
      {
        form: "require-call",
        position: 79,
        specifier: { site: "computed", text: "localModule", line: 4 },
      },
    ]);
  });

  it("reads every written import of a script in source order, whatever its depth", () => {
    const readWrittenImports = createWrittenImportsReader({
      parse: createParsePort({ syntaxApi }),
    });

    const written = readWrittenImports({
      file: "../rules/a.mts",
      text: 'import type { A } from "./a.ts";\nconst text = `import b from "./b.ts";`;\nconst later = () => import("./c.ts");\n',
    });

    expect(written).toStrictEqual([
      {
        form: "import-from",
        binding: "type-only",
        position: 23,
        specifier: { site: "literal", text: "./a.ts", start: 24, end: 30, line: 1 },
      },
      {
        form: "import-call",
        position: 100,
        specifier: { site: "literal", text: "./c.ts", start: 101, end: 107, line: 3 },
      },
    ]);
  });

  it("reads no imports of a file that is not a script", () => {
    const readWrittenImports = createWrittenImportsReader({
      parse: createParsePort({ syntaxApi }),
    });

    const written = readWrittenImports({ file: "guide.md", text: 'import "./a.ts";\n' });

    expect(written).toStrictEqual([]);
  });
});

describe("mapNodeToWrittenImports", () => {
  it.each([
    { source: 'import a from "x";', binding: "value", form: "import-from", position: 14 },
    {
      source: 'import type { A } from "x";',
      binding: "type-only",
      form: "import-from",
      position: 23,
    },
    {
      source: 'import { type A } from "x";',
      binding: "named-types",
      form: "import-from",
      position: 23,
    },
    {
      source: 'import { type A, B } from "x";',
      binding: "value",
      form: "import-from",
      position: 26,
    },
    {
      source: 'import a, { type B } from "x";',
      binding: "value",
      form: "import-from",
      position: 26,
    },
    {
      source: 'import {} from "x";',
      binding: "named-types",
      form: "import-from",
      position: 15,
    },
    {
      source: 'import * as a from "x";',
      binding: "value",
      form: "import-from",
      position: 19,
    },
    {
      source: 'export { type A } from "x";',
      binding: "named-types",
      form: "export-from",
      position: 23,
    },
    {
      source: 'export { type A, B } from "x";',
      binding: "value",
      form: "export-from",
      position: 26,
    },
    { source: 'export * from "x";', binding: "value", form: "export-from", position: 14 },
    {
      source: 'export type { A } from "x";',
      binding: "type-only",
      form: "export-from",
      position: 23,
    },
    { source: 'import a = require("x");', binding: "value", form: "import-equals", position: 19 },
    {
      source: 'import type a = require("x");',
      binding: "type-only",
      form: "import-equals",
      position: 24,
    },
  ] as const)(
    "reads the statement $source as a $binding $form",
    ({ source, binding, form, position }) => {
      const tree = syntaxApi.createSourceFile("a.ts", source, syntaxApi.ScriptTarget.Latest, true);
      const node = tree.getChildAt(0, tree).getChildAt(0, tree);

      const written = mapNodeToWrittenImports({ syntaxApi, tree, node });

      expect(written).toStrictEqual([
        {
          form,
          binding,
          position,
          specifier: {
            site: "literal",
            text: "x",
            start: position + 1,
            end: position + 2,
            line: 1,
          },
        },
      ]);
    },
  );

  it("reads a side-effect import, which binds nothing", () => {
    const source = 'import "x";';
    const tree = syntaxApi.createSourceFile("a.ts", source, syntaxApi.ScriptTarget.Latest, true);
    const node = tree.getChildAt(0, tree).getChildAt(0, tree);

    const written = mapNodeToWrittenImports({ syntaxApi, tree, node });

    expect(written).toStrictEqual([
      {
        form: "side-effect-import",
        position: 7,
        specifier: { site: "literal", text: "x", start: 8, end: 9, line: 1 },
      },
    ]);
  });

  it.each([
    { source: 'import("x");', form: "import-call", position: 7 },
    { source: 'require("x");', form: "require-call", position: 8 },
    { source: 'vi.mock("x");', form: "module-mock", position: 8 },
  ] as const)("reads the call $source as $form", ({ source, form, position }) => {
    const tree = syntaxApi.createSourceFile("a.ts", source, syntaxApi.ScriptTarget.Latest, true);
    const node = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(0, tree);

    const written = mapNodeToWrittenImports({ syntaxApi, tree, node });

    expect(written).toStrictEqual([
      {
        form,
        position,
        specifier: { site: "literal", text: "x", start: position + 1, end: position + 2, line: 1 },
      },
    ]);
  });

  it("reads an import type, and gives a computed specifier its position", () => {
    const source = 'type A = import("x").A;\nimport(name);';
    const tree = syntaxApi.createSourceFile("a.ts", source, syntaxApi.ScriptTarget.Latest, true);
    const statements = tree.getChildAt(0, tree);
    const typed = statements.getChildAt(0, tree).getChildAt(3, tree);
    const computed = statements.getChildAt(1, tree).getChildAt(0, tree);

    const importType = mapNodeToWrittenImports({ syntaxApi, tree, node: typed });
    const importCall = mapNodeToWrittenImports({ syntaxApi, tree, node: computed });

    expect([importType, importCall]).toStrictEqual([
      [
        {
          form: "import-type",
          position: 16,
          specifier: { site: "literal", text: "x", start: 17, end: 18, line: 1 },
        },
      ],
      [
        {
          form: "import-call",
          position: 31,
          specifier: { site: "computed", text: "name", line: 2 },
        },
      ],
    ]);
  });
});

describe("mapNodeToImportedNames", () => {
  it.each([
    { name: "a named value import", text: 'import { build } from "./a.ts";\n', names: ["build"] },
    {
      name: "a default and a named value",
      text: 'import open, { build } from "./a.ts";\n',
      names: ["open", "build"],
    },
    { name: "a namespace import", text: 'import * as files from "./a.ts";\n', names: ["files"] },
    {
      name: "a renamed import, by its local name",
      text: 'import { build as make, "expect" as check } from "./a.ts";\n',
      names: ["make", "check"],
    },
    { name: "an import-equals", text: 'import files = require("./a.ts");\n', names: ["files"] },
    { name: "an import type", text: 'import type { Port } from "./a.ts";\n', names: [] },
    {
      name: "type names beside a value",
      text: 'import { type Port, build } from "./a.ts";\n',
      names: ["build"],
    },
    { name: "an empty named list", text: 'import {} from "./a.ts";\n', names: [] },
    { name: "a side-effect import", text: 'import "./a.ts";\n', names: [] },
    {
      name: "an import-equals of a type",
      text: 'import type files = require("./a.ts");\n',
      names: [],
    },
    { name: "a re-export", text: 'export { build } from "./a.ts";\n', names: [] },
    { name: "an empty re-export", text: 'export {} from "./a.ts";\n', names: [] },
  ] as const)("reads the value names $name binds", ({ text, names }) => {
    const tree = syntaxApi.createSourceFile("a.ts", text, syntaxApi.ScriptTarget.Latest, true);
    const [statement] = tree.statements;
    assert(statement !== undefined);

    const read = mapNodeToImportedNames({
      syntaxApi,
      node: statement,
      form: "value",
      naming: "local",
    });

    expect(read).toEqual(names);
  });

  it.each([
    {
      name: "an import type, by its imported names",
      text: 'import type { Port, Store as Kept, "wire-format" as Wire } from "./a.ts";\n',
      names: ["Port", "Store", "wire-format"],
    },
    { name: "a default import type", text: 'import type Port from "./a.ts";\n', names: ["Port"] },
    {
      name: "a namespace import type",
      text: 'import type * as ports from "./a.ts";\n',
      names: ["ports"],
    },
    {
      name: "type names beside a value",
      text: 'import open, { type Port, build } from "./a.ts";\n',
      names: ["Port"],
    },
    {
      name: "an import-equals of a type",
      text: 'import type files = require("./a.ts");\n',
      names: ["files"],
    },
    { name: "a value import", text: 'import open, * as files from "./a.ts";\n', names: [] },
    { name: "an import-equals", text: 'import files = require("./a.ts");\n', names: [] },
    { name: "a side-effect import", text: 'import "./a.ts";\n', names: [] },
    { name: "a type re-export", text: 'export type { Port } from "./a.ts";\n', names: [] },
  ] as const)("reads the type names $name takes", ({ text, names }) => {
    const tree = syntaxApi.createSourceFile("a.ts", text, syntaxApi.ScriptTarget.Latest, true);
    const [statement] = tree.statements;
    assert(statement !== undefined);

    const read = mapNodeToImportedNames({
      syntaxApi,
      node: statement,
      form: "type",
      naming: "imported",
    });

    expect(read).toEqual(names);
  });
});

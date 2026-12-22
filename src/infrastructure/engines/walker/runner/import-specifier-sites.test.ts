import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createImportSpecifierSites, mapNodeToImportedNames } from "./import-specifier-sites.ts";
import { defaultTypeScriptModules } from "./toolchain/typescript-parse.ts";
import { createParsePort } from "./toolchain/typescript-toolchain.ts";

const { default: syntaxApi } = await defaultTypeScriptModules.typescript();

const SCRIPT = "acme/mechanisms/eslint/ACME-1/draft.ts";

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
    { name: "a computed dynamic import", text: "const module = await import(name);\n", line: 1 },
    { name: "a computed require", text: "\nconst names = require(name);\n", line: 2 },
    { name: "a mock path with a substitution", text: "vi.mock(`./${name}`);\n", line: 1 },
  ])("names the line of $name as a computed site", ({ text, line }) => {
    const script = createRepoPath(SCRIPT);
    assert(script.outcome === "ok");
    const readSites = createImportSpecifierSites({ parse: createParsePort({ syntaxApi }) });

    const found = readSites({ file: script.value, text });

    expect(found).toStrictEqual([{ site: "computed", line }]);
  });

  it("finds no sites in a file that is not a script", () => {
    const dataFile = createRepoPath("acme/mechanisms/eslint/ACME-1/data.json");
    assert(dataFile.outcome === "ok");
    const readSites = createImportSpecifierSites({ parse: createParsePort({ syntaxApi }) });

    const found = readSites({
      file: dataFile.value,
      text: '{ "import": "./gone.ts" }\n',
    });

    expect(found).toStrictEqual([]);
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
      text: 'import { build as make } from "./a.ts";\n',
      names: ["make"],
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

    const read = mapNodeToImportedNames({ syntaxApi, node: statement, form: "value" });

    expect(read).toEqual(names);
  });

  it.each([
    {
      name: "an import type",
      text: 'import type { Port, Store as Kept } from "./a.ts";\n',
      names: ["Port", "Kept"],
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
  ] as const)("reads the type names $name binds", ({ text, names }) => {
    const tree = syntaxApi.createSourceFile("a.ts", text, syntaxApi.ScriptTarget.Latest, true);
    const [statement] = tree.statements;
    assert(statement !== undefined);

    const read = mapNodeToImportedNames({ syntaxApi, node: statement, form: "type" });

    expect(read).toEqual(names);
  });
});

import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptModules,
  type SyntaxNode,
  type SyntaxTree,
} from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./import-boundaries.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });

const FILE = "src/import-source.ts";
const ADDRESS: CheckAddressText = "outside-import-past-a-boundary#import-or-require";
const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();
const CONFIGURED_PACKAGES: readonly string[] = ["eslint", "hono", "winston", "@acme/payments"];

const BINDING_WITH_NO_SETTINGS = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot:
    "/install/infrastructure/engines/walker/outside-import-past-a-boundary/import-or-require",
  settingValues: {},
  settings: { module: "import-boundaries.ts" },
} satisfies Omit<CheckBinding, "edition">;
const BINDING = {
  ...BINDING_WITH_NO_SETTINGS,
  settingValues: { confinedOutsideDependencies: { kind: "text-list", value: CONFIGURED_PACKAGES } },
} satisfies Omit<CheckBinding, "edition">;

const bannedHit = (request: { readonly line: number; readonly specifier: string }) => ({
  check: ADDRESS,
  anchor: { line: request.line, column: 0 },
  snippet: `banned third-party import: ${request.specifier} — use its recorded wrapping boundary`,
  specifics: { "outside-party": request.specifier },
});

const confinedStdlibHit = (request: {
  readonly line: number;
  readonly column: number;
  readonly specifier: string;
}) => ({
  check: ADDRESS,
  anchor: { line: request.line, column: request.column },
  snippet: `bare node: stdlib import - confined; only a wrapping file this repository records as an authorised location may import it: ${request.specifier}`,
  specifics: { "outside-party": request.specifier },
});

const createUnreadableText = (file: RepoPath) =>
  vi.fn<WalkerFile["readText"]>().mockReturnValue({
    outcome: "failed",
    error: { kind: "file-unreadable", file, detail: "piece must use supplied source" },
  });

const parseSource = (source: string): SyntaxTree =>
  SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true);

const createAnchorAt = () =>
  vi
    .fn<(request: { readonly position: number }) => Anchor>()
    .mockReturnValue({ line: 1, column: 0 });

const statementAt = (request: { readonly tree: SyntaxTree; readonly index: number }): SyntaxNode =>
  request.tree.getChildAt(0, request.tree).getChildAt(request.index, request.tree);

const expressionAt = (request: { readonly tree: SyntaxTree; readonly index: number }): SyntaxNode =>
  statementAt(request).getChildAt(0, request.tree);

describe("edition 1 reads an import or export whose from is on the specifier's line", () => {
  it.each([
    { name: "an import", source: 'import a from "hono";', specifier: "hono", position: 14 },
    {
      name: "a type-only import",
      source: "import type { Rule } from 'eslint';",
      specifier: "eslint",
      position: 26,
    },
    {
      name: "an export",
      source: 'export * from "winston";',
      specifier: "winston",
      position: 14,
    },
    {
      name: "a clause over several lines",
      source: 'import {\r\n  a,\r\n} from "hono";',
      specifier: "hono",
      position: 23,
    },
    {
      name: "a tab after from",
      source: 'import a from\t"hono";',
      specifier: "hono",
      position: 14,
    },
    {
      name: "a nested subpath",
      source: 'import a from "hono/utils/http-status";',
      specifier: "hono/utils/http-status",
      position: 14,
    },
    {
      name: "a scoped package",
      source: 'import a from "@acme/payments";',
      specifier: "@acme/payments",
      position: 14,
    },
    {
      name: "a subpath of a scoped package",
      source: 'import a from "@acme/payments/client";',
      specifier: "@acme/payments/client",
      position: 14,
    },
  ])("flags $name", ({ source, specifier, position }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const node = statementAt({ tree, index: 0 });
    createAnchor.mockReturnValueOnce({ line: 7, column: 3 });

    readNode({ node });

    const hits = readHits();

    expect([hits, createAnchor.mock.calls]).toEqual([
      [{ ...bannedHit({ line: 7, specifier }), anchor: { line: 7, column: 3 } }],
      [[{ position }]],
    ]);
  });

  it.each([
    { name: "a specifier on the line after from", source: 'import a from\n"hono";' },
    { name: "an indented specifier on the line after from", source: 'export * from\r\n  "hono";' },
    { name: "a side-effect import", source: 'import "hono";' },
    { name: "an import-equals require", source: 'import a = require("hono");' },
    { name: "text in a string", source: "const text = \" from 'hono' \";" },
    { name: "text in a comment", source: '// from "hono"\nconst a = 1;' },
    { name: "a longer package name", source: 'import a from "honox";' },
    { name: "a hyphenated package name", source: 'import a from "hono-extra/cors";' },
    { name: "a dotted package name", source: 'import a from "hono.cors";' },
    { name: "a longer scope", source: 'import a from "@acmex/payments";' },
    { name: "a longer scoped name", source: 'import a from "@acme/payments-client";' },
    { name: "another package in the scope", source: 'import a from "@acme/ledger";' },
    { name: "the scope alone", source: 'import a from "@acme";' },
  ])("leaves $name", ({ source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const node = statementAt({ tree, index: 0 });

    readNode({ node });

    const hits = readHits();

    expect(hits).toEqual([]);
  });

  it.each([
    { name: "a require call", source: 'require("hono");' },
    { name: "an import call", source: 'import("hono");' },
  ])("leaves $name", ({ source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const node = expressionAt({ tree, index: 0 });

    readNode({ node });

    const hits = readHits();

    expect(hits).toEqual([]);
  });
});

describe("the node: imports it finds beside confined packages", () => {
  it("finds confined packages and node: imports in the order the file writes them", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `import fs from "node:fs";\r\nimport logger from "winston";\r\nexport * from "node:path";\r\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const imported = statementAt({ tree, index: 0 });
    const confined = statementAt({ tree, index: 1 });
    const exported = statementAt({ tree, index: 2 });
    createAnchor
      .mockReturnValueOnce({ line: 1, column: 15 })
      .mockReturnValueOnce({ line: 2, column: 19 })
      .mockReturnValueOnce({ line: 3, column: 14 });

    readNode({ node: imported });
    readNode({ node: confined });
    readNode({ node: exported });

    const finishedObservations = observers.readHits();
    const finished = prepared.value.readHits();

    expect(finishedObservations).toEqual([
      confinedStdlibHit({ line: 1, column: 15, specifier: "node:fs" }),
      { ...bannedHit({ line: 2, specifier: "winston" }), anchor: { line: 2, column: 19 } },
      confinedStdlibHit({ line: 3, column: 14, specifier: "node:path" }),
    ]);
    expect(createAnchor.mock.calls).toEqual([
      [{ position: 15 }],
      [{ position: 46 }],
      [{ position: 72 }],
    ]);
    expect(readText).not.toHaveBeenCalled();
    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("retains import-type, external import-equals, dynamic import and literal require observations in supplied order", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `type Stats = import("node:fs").Stats;\nimport path = require("node:path");\nimport("node:url");\nrequire("node:crypto");\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    createAnchor
      .mockReturnValueOnce({ line: 1, column: 20 })
      .mockReturnValueOnce({ line: 2, column: 22 })
      .mockReturnValueOnce({ line: 3, column: 7 })
      .mockReturnValueOnce({ line: 4, column: 8 });

    readNode({ node: tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(3, tree) });
    readNode({ node: statementAt({ tree, index: 1 }) });
    readNode({ node: expressionAt({ tree, index: 2 }) });
    readNode({ node: expressionAt({ tree, index: 3 }) });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      confinedStdlibHit({ line: 1, column: 20, specifier: "node:fs" }),
      confinedStdlibHit({ line: 2, column: 22, specifier: "node:path" }),
      confinedStdlibHit({ line: 3, column: 7, specifier: "node:url" }),
      confinedStdlibHit({ line: 4, column: 8, specifier: "node:crypto" }),
    ]);
    expect(createAnchor.mock.calls).toEqual([
      [{ position: 20 }],
      [{ position: 60 }],
      [{ position: 81 }],
      [{ position: 102 }],
    ]);
  });

  it("preserves shadowed require and first-argument quirks while excluding property calls, computed strings and unprefixed modules", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `const require = loader;\nrequire("node:fs", "ignored");\nloader.require("node:path");\nrequire(name);\nrequire("fs");\nimport(\`node:\${name}\`);\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const shadowedRequire = expressionAt({ tree, index: 1 });
    const propertyRequire = expressionAt({ tree, index: 2 });
    const computedRequire = expressionAt({ tree, index: 3 });
    const unprefixedRequire = expressionAt({ tree, index: 4 });
    const templateImport = expressionAt({ tree, index: 5 });
    createAnchor.mockReturnValue({ line: 2, column: 8 });

    readNode({ node: shadowedRequire });
    readNode({ node: propertyRequire });
    readNode({ node: computedRequire });
    readNode({ node: unprefixedRequire });
    readNode({ node: templateImport });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      confinedStdlibHit({ line: 2, column: 8, specifier: "node:fs" }),
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 32 });
  });

  it.each([
    { fileName: "src/node_modules/imports.ts", writtenEdition: "3", kind: "skipped" },
    { fileName: "vendor/imports.ts", writtenEdition: "3", kind: "skipped" },
    { fileName: "dist/imports.mjs", writtenEdition: "3", kind: "skipped" },
    { fileName: "src/vendor/imports.ts", writtenEdition: "1", kind: "syntax" },
    { fileName: "src/Imports.tsx", writtenEdition: "1", kind: "syntax" },
    { fileName: "src/imports.test.ts", writtenEdition: "1", kind: "syntax" },
    { fileName: "src/imports.d.ts", writtenEdition: "1", kind: "syntax" },
    { fileName: "src/imports.js", writtenEdition: "2", kind: "skipped" },
    { fileName: "src/imports.mts", writtenEdition: "2", kind: "skipped" },
    { fileName: "src/imports.js", writtenEdition: "3", kind: "syntax" },
    { fileName: "src/imports.mts", writtenEdition: "3", kind: "syntax" },
    { fileName: "src/imports.cjs", writtenEdition: "3", kind: "syntax" },
    { fileName: "src/imports.json", writtenEdition: "3", kind: "skipped" },
  ] as const)(
    "gives $fileName a $kind check at edition $writtenEdition without reading it",
    ({ fileName, writtenEdition, kind }) => {
      const edition = createEdition(writtenEdition);
      assert(edition.outcome === "ok");
      const file = repoPathSchema.parse(fileName);
      const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "file-unreadable", file, detail: "unexpected piece read" },
      });

      const prepared = check.createPreparedCheck({
        bindings: [{ ...BINDING, edition: edition.value }],
        repository: {
          files: [file],
          readPresence: vi.fn().mockReturnValue("present"),
          disk: EMPTY_DISK,
          testFiles: DEFAULT_TEST_FILES,
          readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
        },
        syntaxApi: SYNTAX_API,
      });
      assert(prepared.outcome === "ok");

      const selected = prepared.value.createFileCheck({ file, readText });

      assert(selected.outcome === "ok");
      expect(selected.value.kind).toBe(kind);
      expect(readText).not.toHaveBeenCalled();
    },
  );
});

describe("edition 3 beside an earlier edition", () => {
  it("raises an import in a JavaScript file only for the binding at edition 3", () => {
    const filePath = createRepoPath("src/reads-file.mjs");
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const thirdEdition = createEdition("3");
    assert(thirdEdition.outcome === "ok");
    const later: CheckAddressText = "acme-imports#import-or-require";
    const prepared = check.createPreparedCheck({
      bindings: [
        { ...BINDING, edition: secondEdition.value },
        { ...BINDING, address: later, edition: thirdEdition.value },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource('import fs from "node:fs";\nimport { a } from "hono";\n');
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const stdlib = statementAt({ tree, index: 0 });
    const confined = statementAt({ tree, index: 1 });

    readNode({ node: stdlib });
    readNode({ node: confined });

    const hits = readHits();

    expect(hits).toEqual([
      { ...confinedStdlibHit({ line: 1, column: 0, specifier: "node:fs" }), check: later },
      { ...bannedHit({ line: 1, specifier: "hono" }), check: later },
    ]);
  });
});

describe("with no package confined", () => {
  it("flags the node: import and leaves the packages", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `import a from "eslint";\nimport b from "winston";\nimport fs from "node:fs";\n`;
    const prepared = check.createPreparedCheck({
      bindings: [
        {
          ...{
            ...BINDING_WITH_NO_SETTINGS,
            settingValues: { confinedOutsideDependencies: { kind: "text-list", value: [] } },
          },
          edition: firstEdition.value,
        },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const packageImport = statementAt({ tree, index: 0 });
    const nodeImport = statementAt({ tree, index: 2 });
    createAnchor.mockReturnValueOnce({ line: 3, column: 15 });

    readNode({ node: packageImport });
    readNode({ node: nodeImport });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      confinedStdlibHit({ line: 3, column: 15, specifier: "node:fs" }),
    ]);
  });
});

describe("the confined package setting", () => {
  it.each([
    { name: "no confined list", binding: BINDING_WITH_NO_SETTINGS },
    {
      name: "a package list of another kind",
      binding: {
        ...BINDING_WITH_NO_SETTINGS,
        settingValues: { confinedOutsideDependencies: { kind: "pattern-list", value: [] } },
      } satisfies Omit<CheckBinding, "edition">,
    },
  ])("refuses to prepare with $name, naming the check", ({ binding }) => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [{ ...binding, edition: firstEdition.value }],
      repository: {
        files: [file.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });

    expect(prepared).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-undeclared",
        pieceRoot:
          "/install/infrastructure/engines/walker/outside-import-past-a-boundary/import-or-require",
        check: "outside-import-past-a-boundary#import-or-require",
        settingKind: "text-list",
        setting: "confinedOutsideDependencies",
      },
    });
  });
});

describe("edition 2 reads every form of import", () => {
  it("flags nothing from text in a string or a comment that reads like an import", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = `" from 'hono' ";\n// from "uuid"\n\`from "eslint"\`;\n`;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: secondEdition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const stringText = expressionAt({ tree, index: 0 });
    const templateText = expressionAt({ tree, index: 1 });

    readNode({ node: stringText });
    readNode({ node: templateText });

    const finishedObservations = observers.readHits();

    expect([finishedObservations, createAnchor.mock.calls]).toEqual([[], []]);
  });

  it("flags a listed package or its subpath where an import, a side-effect import or an export writes it, and leaves a longer name", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = `import { Hono } from "hono";\nimport "hono/cors";\nexport { client } from "hono/client";\nimport extra from "hono-extra";\n`;
    const prepared = check.createPreparedCheck({
      bindings: [
        {
          ...{
            ...BINDING_WITH_NO_SETTINGS,
            settingValues: { confinedOutsideDependencies: { kind: "text-list", value: ["hono"] } },
          },
          edition: secondEdition.value,
        },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const named = statementAt({ tree, index: 0 });
    const sideEffect = statementAt({ tree, index: 1 });
    const reExport = statementAt({ tree, index: 2 });
    const longerName = statementAt({ tree, index: 3 });
    createAnchor
      .mockReturnValueOnce({ line: 1, column: 21 })
      .mockReturnValueOnce({ line: 2, column: 7 })
      .mockReturnValueOnce({ line: 3, column: 23 });

    readNode({ node: named });
    readNode({ node: sideEffect });
    readNode({ node: reExport });
    readNode({ node: longerName });

    const finishedObservations = observers.readHits();

    expect([finishedObservations, createAnchor.mock.calls]).toEqual([
      [
        { ...bannedHit({ line: 1, specifier: "hono" }), anchor: { line: 1, column: 21 } },
        { ...bannedHit({ line: 2, specifier: "hono/cors" }), anchor: { line: 2, column: 7 } },
        { ...bannedHit({ line: 3, specifier: "hono/client" }), anchor: { line: 3, column: 23 } },
      ],
      [[{ position: 21 }], [{ position: 36 }], [{ position: 72 }]],
    ]);
  });

  it("flags a listed package written on the line after from or in a require, beside a node: import", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = `import shape from\n"hono";\nrequire("hono");\nimport fs from "node:fs";\n`;
    const prepared = check.createPreparedCheck({
      bindings: [
        {
          ...{
            ...BINDING_WITH_NO_SETTINGS,
            settingValues: { confinedOutsideDependencies: { kind: "text-list", value: ["hono"] } },
          },
          edition: secondEdition.value,
        },
      ],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const nextLine = statementAt({ tree, index: 0 });
    const required = expressionAt({ tree, index: 1 });
    const stdlib = statementAt({ tree, index: 2 });
    createAnchor
      .mockReturnValueOnce({ line: 2, column: 0 })
      .mockReturnValueOnce({ line: 3, column: 8 })
      .mockReturnValueOnce({ line: 4, column: 15 });

    readNode({ node: nextLine });
    readNode({ node: required });
    readNode({ node: stdlib });

    const finishedObservations = observers.readHits();

    expect([finishedObservations, createAnchor.mock.calls]).toEqual([
      [
        bannedHit({ line: 2, specifier: "hono" }),
        { ...bannedHit({ line: 3, specifier: "hono" }), anchor: { line: 3, column: 8 } },
        confinedStdlibHit({ line: 4, column: 15, specifier: "node:fs" }),
      ],
      [[{ position: 18 }], [{ position: 34 }], [{ position: 58 }]],
    ]);
  });

  it.each([
    { name: "a specifier on the line after from", source: 'import a from\n"hono";', position: 14 },
    { name: "a side-effect import", source: 'import "hono";', position: 7 },
    { name: "an import-equals require", source: 'import a = require("hono");', position: 19 },
  ])("flags $name", ({ source, position }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const node = statementAt({ tree, index: 0 });
    createAnchor.mockReturnValueOnce({ line: 7, column: 3 });

    readNode({ node });

    const hits = readHits();

    expect([hits, createAnchor.mock.calls]).toEqual([
      [{ ...bannedHit({ line: 7, specifier: "hono" }), anchor: { line: 7, column: 3 } }],
      [[{ position }]],
    ]);
  });

  it.each([
    { name: "a mocked module", source: 'vi.mock("hono");' },
    { name: "a mocked node: module", source: 'vi.mock("node:fs");' },
    { name: "a computed specifier", source: "import(hono);" },
  ])("leaves $name", ({ source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const edition = createEdition("2");
    assert(edition.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: edition.value }],
      repository: {
        files: [filePath.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const node = expressionAt({ tree, index: 0 });

    readNode({ node });

    const hits = readHits();

    expect(hits).toEqual([]);
  });
});

it.each([
  {
    role: "domain",
    expected: [
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "outside import: zod/v4 — use its adapter",
        specifics: { "outside-party": { dependency: "zod" } },
      },
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "outside import: node:fs — use its adapter",
        specifics: { "outside-party": { dependency: "fs" } },
      },
    ],
  },
  { role: "adapters", expected: [] },
] as const)(
  "judges outside imports in a $role test by its layer, leaving its harness and internal targets alone",
  ({ role, expected }) => {
    const folder = repoPathSchema.parse("src");
    const paths = ["src/model.ts", "tsconfig.json", "package.json", "packages/prices/package.json"];
    const texts = {
      "src/model.ts": "export const order = 1;",
      "package.json": '{"workspaces":["packages/*"]}',
      "packages/prices/package.json": '{"name":"@team/prices"}',
      "tsconfig.json": '{"compilerOptions":{"paths":{"#orders/*":["./src/*"]}}}',
    };
    const file = repoPathSchema.parse("src/order.test.ts");
    const edition = createEdition("4");
    assert(edition.outcome === "ok");
    const source =
      'import { expect as check } from "tester";\nimport { z } from "zod/v4";\nimport { order } from "#orders/model";\nimport { price } from "@team/prices";\nimport { readFile } from "node:fs";\nimport { Order } from "./model";';
    const binding = {
      ...BINDING_WITH_NO_SETTINGS,
      edition: edition.value,
      settingValues: { confinedOutsideDependencies: { kind: "text-list", value: [] } },
    } satisfies CheckBinding;
    const prepared = check.createPreparedCheck({
      bindings: [binding],
      repository: {
        files: repoPathSchema.array().parse([file, ...paths]),
        readPresence: () => "present",
        disk: textsDisk({ root: "/repo", texts }),
        testFiles: DEFAULT_TEST_FILES,
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      layers: [{ name: role, role, folders: [folder], reaches: [] }],
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const selected = prepared.value.createFileCheck({ file, readText: createUnreadableText(file) });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const sourceFile = parseSource(source);
    const observers = selected.value.createObservers({
      sourceFile,
      createAnchor: createAnchorAt(),
    });
    const { readNode } = observers;
    assert.isDefined(readNode);

    sourceFile.forEachChild((node) => readNode({ node }));
    const hits = observers.readHits();

    expect(hits).toEqual(expected);
  },
);

it("hands the text check its own binding and judges a parse of our own by the repository's files", () => {
  const file = repoPathSchema.parse("src/order.ts");
  const edition = createEdition("4");
  assert(edition.outcome === "ok");
  const outside = {
    ...BINDING_WITH_NO_SETTINGS,
    edition: edition.value,
    settingValues: { confinedOutsideDependencies: { kind: "text-list", value: [] } },
  } satisfies CheckBinding;
  const text = {
    ...BINDING_WITH_NO_SETTINGS,
    address: "text-past-its-reader#parse-or-stringify",
    edition: edition.value,
  } satisfies CheckBinding;
  const prepared = check.createPreparedCheck({
    bindings: [outside, text],
    repository: {
      files: repoPathSchema.array().parse([file, "src/own.ts"]),
      readPresence: () => "present",
      disk: EMPTY_DISK,
      testFiles: DEFAULT_TEST_FILES,
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    layers: [
      { name: "domain", role: "domain", folders: [repoPathSchema.parse("src")], reaches: [] },
    ],
    syntaxApi: SYNTAX_API,
  });
  assert(prepared.outcome === "ok");
  const selected = prepared.value.createFileCheck({ file, readText: createUnreadableText(file) });
  assert(selected.outcome === "ok");
  assert(selected.value.kind === "syntax");
  const sourceFile = parseSource(
    'import * as YAML from "yaml";\nimport { parse } from "./own.ts";\nYAML.parse(a);\nparse(b);\n',
  );
  const observers = selected.value.createObservers({ sourceFile, createAnchor: createAnchorAt() });
  const { readNode } = observers;
  assert.isDefined(readNode);
  const read = (node: SyntaxNode): void => {
    readNode({ node });
    node.forEachChild(read);
  };

  read(sourceFile);
  const hits = observers.readHits();

  expect(hits).toEqual([
    {
      check: ADDRESS,
      anchor: { line: 1, column: 0 },
      snippet: "outside import: yaml — use its adapter",
      specifics: { "outside-party": { dependency: "yaml" } },
    },
    {
      check: "text-past-its-reader#parse-or-stringify",
      anchor: { line: 1, column: 0 },
      snippet: "text parsed or built outside its adapter: YAML.parse",
    },
  ]);
});

it.each([
  { place: "an adapter", file: "src/order.ts", role: "adapters" },
  { place: "a domain test", file: "src/order.test.ts", role: "domain" },
] as const)("hands the text check the layer and test reading of $place", ({ file, role }) => {
  const edition = createEdition("4");
  assert(edition.outcome === "ok");
  const text = {
    ...BINDING_WITH_NO_SETTINGS,
    address: "text-past-its-reader#parse-or-stringify",
    edition: edition.value,
  } satisfies CheckBinding;
  const path = repoPathSchema.parse(file);
  const prepared = check.createPreparedCheck({
    bindings: [text],
    repository: {
      files: [path],
      readPresence: () => "present",
      disk: EMPTY_DISK,
      testFiles: DEFAULT_TEST_FILES,
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    layers: [{ name: role, role, folders: [repoPathSchema.parse("src")], reaches: [] }],
    syntaxApi: SYNTAX_API,
  });
  assert(prepared.outcome === "ok");
  const selected = prepared.value.createFileCheck({
    file: path,
    readText: createUnreadableText(path),
  });
  assert(selected.outcome === "ok");
  assert(selected.value.kind === "syntax");
  const sourceFile = parseSource("JSON.parse(a);\n");
  const observers = selected.value.createObservers({ sourceFile, createAnchor: createAnchorAt() });
  const { readNode } = observers;
  assert.isDefined(readNode);
  const read = (node: SyntaxNode): void => {
    readNode({ node });
    node.forEachChild(read);
  };

  read(sourceFile);
  const hits = observers.readHits();

  expect(hits).toEqual([]);
});

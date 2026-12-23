import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CheckSettingValues } from "../../../../../domain/settings/clause-settings/check-setting-values.ts";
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
const FROM = "fr" + "om";
const IMPORT = "im" + "port";
const REQUIRE = "req" + "uire";
const LINE_COMMENT = "/" + "/";
const CONFIGURED_PACKAGES: readonly string[] = [
  "eslint",
  "winston",
  "winston-transport",
  "better-sqlite3",
  "pino",
  "hono",
  "@hono/node-server",
  "jose",
  "@modelcontextprotocol/sdk",
  "zod-to-json-schema",
  "uuid",
];

const CLAUSE_WITH_NO_SETTINGS = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-19",
  settingValues: {},
  settings: { module: "import-boundaries.ts" },
} satisfies Omit<CheckBinding, "edition">;
const createClause = (request: { readonly settingValues: CheckSettingValues }) => ({
  ...CLAUSE_WITH_NO_SETTINGS,
  settingValues: request.settingValues,
});
const CLAUSE = createClause({
  settingValues: { confinedOutsideDependencies: { kind: "text-list", value: CONFIGURED_PACKAGES } },
});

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

const prepareCheck = ({
  file,
  clause,
}: {
  readonly file: RepoPath;
  readonly clause: CheckBinding;
}) =>
  check.createPreparedCheck({
    bindings: [clause],
    repository: {
      files: [file],
      readPresence: vi.fn().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
    },
    syntaxApi: SYNTAX_API,
  });

const createUnreadableText = (file: RepoPath) =>
  vi.fn<WalkerFile["readText"]>().mockReturnValue({
    outcome: "failed",
    error: {
      kind: "file-unreadable",
      file,
      detail: { kind: "parser-text", parser: "node", text: "piece must use supplied source" },
    },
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

describe("CD-19 existing third-party and redirected stdlib import observations", () => {
  it("preserves raw type-only and comment matches, per-line policy order, deduplication and known text gaps", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${IMPORT} type { Rule } ${FROM} "eslint";\r\nconst literal = " ${FROM} 'hono' ${FROM} 'winston' ${FROM} 'winston' ";\r\n${LINE_COMMENT} ${FROM} "uuid"\r\n${IMPORT} client ${FROM} "hono/client";\r\n${IMPORT} "winston"; ${REQUIRE}("winston"); ${IMPORT}("winston");\r\n${IMPORT} shape ${FROM}\r\n"pino";\r\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: { ...CLAUSE, edition: firstEdition.value },
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      bannedHit({ line: 1, specifier: "eslint" }),
      bannedHit({ line: 2, specifier: "winston" }),
      bannedHit({ line: 2, specifier: "hono" }),
      bannedHit({ line: 3, specifier: "uuid" }),
      bannedHit({ line: 4, specifier: "hono/client" }),
    ]);
    expect(readText).not.toHaveBeenCalled();
    expect(createAnchor).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "CRLF line endings",
      source: `${IMPORT} a ${FROM} "eslint";\r\n${IMPORT} b ${FROM} "uuid";\r\n`,
      hits: [
        bannedHit({ line: 1, specifier: "eslint" }),
        bannedHit({ line: 2, specifier: "uuid" }),
      ],
    },
    {
      name: "a specifier on the line after from",
      source: `${IMPORT} x ${FROM}\n"uuid";\n`,
      hits: [],
    },
    {
      name: "a CRLF specifier on the line after from",
      source: `${IMPORT} x\r\n${FROM}\r\n"uuid";\r\n`,
      hits: [],
    },
    {
      name: "a comment and a string",
      source: `${LINE_COMMENT} ${FROM} "pino"\nconst text = "${FROM} 'pino'";\n`,
      hits: [bannedHit({ line: 1, specifier: "pino" }), bannedHit({ line: 2, specifier: "pino" })],
    },
    {
      name: "tab and mixed whitespace separators",
      source: `${IMPORT} x ${FROM}\t"jose";\n${IMPORT} y ${FROM}  \t 'jose';\n`,
      hits: [bannedHit({ line: 1, specifier: "jose" }), bannedHit({ line: 2, specifier: "jose" })],
    },
    {
      name: "hono beside its subpaths",
      source: `${IMPORT} a ${FROM} "hono";\n${IMPORT} b ${FROM} "hono/cors";\n${IMPORT} c ${FROM} "hono/cookie";\n`,
      hits: [
        bannedHit({ line: 1, specifier: "hono" }),
        bannedHit({ line: 2, specifier: "hono/cors" }),
        bannedHit({ line: 3, specifier: "hono/cookie" }),
      ],
    },
    {
      name: "a final line with no trailing newline",
      source: `${IMPORT} a ${FROM} "winston"`,
      hits: [bannedHit({ line: 1, specifier: "winston" })],
    },
    {
      name: "specifiers that share a prefix or contain regex metacharacters",
      source: `${IMPORT} a ${FROM} "winston-transport";\n${IMPORT} b ${FROM} "@hono/node-server";\n${IMPORT} c ${FROM} "@modelcontextprotocol/sdk";\n`,
      hits: [
        bannedHit({ line: 1, specifier: "winston-transport" }),
        bannedHit({ line: 2, specifier: "@hono/node-server" }),
        bannedHit({ line: 3, specifier: "@modelcontextprotocol/sdk" }),
      ],
    },
    {
      name: "lookalike specifiers",
      source: `${IMPORT} a ${FROM} "honoXcors";\n${IMPORT} b ${FROM} "hono.cors";\n`,
      hits: [],
    },
    { name: "no banned import", source: `const nothing = 1;\n`, hits: [] },
    { name: "an empty file", source: "", hits: [] },
  ])(
    "finds the same per-line banned third-party imports as a scan of every line for $name",
    ({ source, hits }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const prepared = prepareCheck({
        file: filePath.value,
        clause: { ...CLAUSE, edition: firstEdition.value },
      });
      assert(prepared.outcome === "ok");
      const readText = createUnreadableText(filePath.value);
      const file = prepared.value.createFileCheck({ file: filePath.value, readText });
      assert(file.outcome === "ok");
      assert(file.value.kind === "syntax");
      const tree = parseSource(source);
      const createAnchor = createAnchorAt();
      const observers = file.value.createObservers({ sourceFile: tree, createAnchor });

      const finishedObservations = observers.readHits();

      expect(finishedObservations).toEqual(hits);
    },
  );

  it.each([
    { specifier: "eslint" },
    { specifier: "winston" },
    { specifier: "winston-transport" },
    { specifier: "better-sqlite3" },
    { specifier: "pino" },
    { specifier: "hono" },
    { specifier: "@hono/node-server" },
    { specifier: "hono/cors" },
    { specifier: "hono/cookie" },
    { specifier: "hono/types" },
    { specifier: "hono/utils/http-status" },
    { specifier: "jose" },
    { specifier: "@modelcontextprotocol/sdk" },
    { specifier: "zod-to-json-schema" },
    { specifier: "uuid" },
  ])("flags $specifier imported alone in a file", ({ specifier }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${IMPORT} a ${FROM} "${specifier}";\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: { ...CLAUSE, edition: firstEdition.value },
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([bannedHit({ line: 1, specifier })]);
  });

  it("returns every raw hit before earlier and later observed stdlib imports under the CD19 clause", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `import fs ${FROM} "node:fs";\r\nimport logger ${FROM} "winston";\r\nexport * ${FROM} "node:path";\r\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: { ...CLAUSE, edition: firstEdition.value },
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
    const exported = statementAt({ tree, index: 2 });
    createAnchor
      .mockReturnValueOnce({ line: 1, column: 15 })
      .mockReturnValueOnce({ line: 3, column: 14 });

    readNode({ node: imported });
    readNode({ node: exported });

    const finishedObservations = observers.readHits();
    const finished = prepared.value.readHits();

    expect(finishedObservations).toEqual([
      bannedHit({ line: 2, specifier: "winston" }),
      confinedStdlibHit({ line: 1, column: 15, specifier: "node:fs" }),
      confinedStdlibHit({ line: 3, column: 14, specifier: "node:path" }),
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 15 }], [{ position: 72 }]]);
    expect(readText).not.toHaveBeenCalled();
    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("retains import-type, external import-equals, dynamic import and literal require observations in supplied order", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `type Stats = ${IMPORT}("node:fs").Stats;\n${IMPORT} path = ${REQUIRE}("node:path");\n${IMPORT}("node:url");\n${REQUIRE}("node:crypto");\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: { ...CLAUSE, edition: firstEdition.value },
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
    const importType = tree.getChildAt(0, tree).getChildAt(0, tree).getChildAt(3, tree);
    const importEquals = statementAt({ tree, index: 1 });
    const dynamicImport = expressionAt({ tree, index: 2 });
    const required = expressionAt({ tree, index: 3 });
    createAnchor
      .mockReturnValueOnce({ line: 1, column: 20 })
      .mockReturnValueOnce({ line: 2, column: 22 })
      .mockReturnValueOnce({ line: 3, column: 7 })
      .mockReturnValueOnce({ line: 4, column: 8 });

    readNode({ node: importType });
    readNode({ node: importEquals });
    readNode({ node: dynamicImport });
    readNode({ node: required });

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
    const source = `const ${REQUIRE} = loader;\n${REQUIRE}("node:fs", "ignored");\nloader.${REQUIRE}("node:path");\n${REQUIRE}(name);\n${REQUIRE}("fs");\n${IMPORT}(\`node:\${name}\`);\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: { ...CLAUSE, edition: firstEdition.value },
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
    { name: "all-depth exclusion", fileName: "src/node_modules/imports.ts", kind: "skipped" },
    { name: "root-only exclusion", fileName: "vendor/imports.ts", kind: "skipped" },
    { name: "nested root-only directory", fileName: "src/vendor/imports.ts", kind: "syntax" },
    { name: "TSX source", fileName: "src/Imports.tsx", kind: "syntax" },
    { name: "test source", fileName: "src/imports.test.ts", kind: "syntax" },
    { name: "declaration source", fileName: "src/imports.d.ts", kind: "syntax" },
    { name: "physical script retained", fileName: "scripts/imports.ts", kind: "syntax" },
    { name: "non-TypeScript union candidate", fileName: "src/imports.js", kind: "skipped" },
  ])("preserves its own source population without reading for $name", ({ fileName, kind }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        file,
        detail: { kind: "parser-text", parser: "node", text: "unexpected piece read" },
      },
    });

    const prepared = prepareCheck({ file, clause: { ...CLAUSE, edition: firstEdition.value } });
    assert(prepared.outcome === "ok");

    const selected = prepared.value.createFileCheck({ file, readText });

    assert(selected.outcome === "ok");
    expect(selected.value.kind).toBe(kind);
    expect(readText).not.toHaveBeenCalled();
  });
});

describe("CD-19 confined packages come from the clause settings", () => {
  it("confines no third-party package by default while still flagging node: imports", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${IMPORT} a ${FROM} "eslint";\n${IMPORT} b ${FROM} "winston";\n${IMPORT} fs ${FROM} "node:fs";\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: {
        ...createClause({
          settingValues: { confinedOutsideDependencies: { kind: "text-list", value: [] } },
        }),
        edition: firstEdition.value,
      },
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
    const nodeImport = statementAt({ tree, index: 2 });
    createAnchor.mockReturnValueOnce({ line: 3, column: 15 });

    readNode({ node: nodeImport });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      confinedStdlibHit({ line: 3, column: 15, specifier: "node:fs" }),
    ]);
  });

  it("flags only the packages a repository confines", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${IMPORT} a ${FROM} "@acme/payments";\n${IMPORT} b ${FROM} "winston";\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: {
        ...createClause({
          settingValues: {
            confinedOutsideDependencies: { kind: "text-list", value: ["@acme/payments"] },
          },
        }),
        edition: firstEdition.value,
      },
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([bannedHit({ line: 1, specifier: "@acme/payments" })]);
  });
});

describe("CD-19 names, as data on each hit, the import that raised it", () => {
  it("gives a confined package's specifier exactly as the source wrote it, subpath and scope included", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${IMPORT} fp ${FROM} "lodash/fp";\n${IMPORT} sub ${FROM} '@scope/pkg/sub';\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: {
        ...createClause({
          settingValues: {
            confinedOutsideDependencies: { kind: "text-list", value: ["lodash", "@scope/pkg"] },
          },
        }),
        edition: firstEdition.value,
      },
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([
      bannedHit({ line: 1, specifier: "lodash/fp" }),
      bannedHit({ line: 2, specifier: "@scope/pkg/sub" }),
    ]);
  });
});

describe("CD-19 package matching", () => {
  it.each([
    { name: "the package itself", packageName: "hono", specifier: "hono" },
    { name: "a subpath of the package", packageName: "hono", specifier: "hono/cors" },
    {
      name: "a nested subpath of the package",
      packageName: "hono",
      specifier: "hono/utils/http-status",
    },
    { name: "a scoped package", packageName: "@acme/payments", specifier: "@acme/payments" },
    {
      name: "a subpath of a scoped package",
      packageName: "@acme/payments",
      specifier: "@acme/payments/client",
    },
  ])("flags $name, reporting the imported specifier", ({ packageName, specifier }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${IMPORT} a ${FROM} "${specifier}";\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: {
        ...createClause({
          settingValues: {
            confinedOutsideDependencies: { kind: "text-list", value: [packageName] },
          },
        }),
        edition: firstEdition.value,
      },
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([bannedHit({ line: 1, specifier })]);
  });

  it.each([
    {
      name: "a package whose name extends the confined one",
      packageName: "hono",
      specifier: "honox",
    },
    { name: "a package joined by a hyphen", packageName: "hono", specifier: "hono-extra/cors" },
    {
      name: "a scope whose name extends the confined scope",
      packageName: "@acme/payments",
      specifier: "@acmex/payments",
    },
    {
      name: "a scoped package whose name extends the confined one",
      packageName: "@acme/payments",
      specifier: "@acme/payments-client",
    },
    {
      name: "another package in the same scope",
      packageName: "@acme/payments",
      specifier: "@acme/ledger",
    },
    { name: "the scope alone", packageName: "@acme/payments", specifier: "@acme" },
  ])("does not flag $name", ({ packageName, specifier }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${IMPORT} a ${FROM} "${specifier}";\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: {
        ...createClause({
          settingValues: {
            confinedOutsideDependencies: { kind: "text-list", value: [packageName] },
          },
        }),
        edition: firstEdition.value,
      },
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([]);
  });
});

describe("CD-19 confined package settings", () => {
  it("matches a confined package holding regular expression characters literally", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${IMPORT} a ${FROM} "lib(x)+";\n${IMPORT} b ${FROM} "libxx";\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: {
        ...createClause({
          settingValues: { confinedOutsideDependencies: { kind: "text-list", value: ["lib(x)+"] } },
        }),
        edition: firstEdition.value,
      },
    });
    assert(prepared.outcome === "ok");
    const readText = createUnreadableText(filePath.value);
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });

    const finishedObservations = observers.readHits();

    expect(finishedObservations).toEqual([bannedHit({ line: 1, specifier: "lib(x)+" })]);
  });

  it.each([
    { name: "no confined list", clause: CLAUSE_WITH_NO_SETTINGS },
    {
      name: "a package list of another kind",
      clause: createClause({
        settingValues: { confinedOutsideDependencies: { kind: "pattern-list", value: [] } },
      }),
    },
  ])("refuses to prepare with $name, naming the clause", ({ clause }) => {
    const file = createRepoPath(FILE);
    assert(file.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [{ ...clause, edition: firstEdition.value }],
      repository: {
        files: [file.value],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: SYNTAX_API,
    });

    expect(prepared).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-undeclared",
        pieceRoot: "/install/mechanisms/audit/CD-19",
        check: "outside-import-past-a-boundary#import-or-require",
        settingKind: "text-list",
        setting: "confinedOutsideDependencies",
      },
    });
  });
});

describe("edition 2 reads the written import, not the line", () => {
  it("keeps the line reader at edition 1, finding a listed package once and never from the syntax tree", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = `${IMPORT} { Hono } ${FROM} "hono";\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: { ...CLAUSE, edition: firstEdition.value },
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

    readNode({ node: named });

    const finishedObservations = observers.readHits();

    expect([finishedObservations, createAnchor.mock.calls]).toEqual([
      [bannedHit({ line: 1, specifier: "hono" })],
      [],
    ]);
  });

  it("flags nothing from text in a string or a comment that reads like an import", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = `" ${FROM} 'hono' ";\n${LINE_COMMENT} ${FROM} "uuid"\n\`${FROM} "eslint"\`;\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: { ...CLAUSE, edition: secondEdition.value },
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
    const source = `${IMPORT} { Hono } ${FROM} "hono";\n${IMPORT} "hono/cors";\nexport { client } ${FROM} "hono/client";\n${IMPORT} extra ${FROM} "hono-extra";\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: {
        ...createClause({
          settingValues: { confinedOutsideDependencies: { kind: "text-list", value: ["hono"] } },
        }),
        edition: secondEdition.value,
      },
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
    const source = `${IMPORT} shape ${FROM}\n"hono";\n${REQUIRE}("hono");\n${IMPORT} fs ${FROM} "node:fs";\n`;
    const prepared = prepareCheck({
      file: filePath.value,
      clause: {
        ...createClause({
          settingValues: { confinedOutsideDependencies: { kind: "text-list", value: ["hono"] } },
        }),
        edition: secondEdition.value,
      },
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
});

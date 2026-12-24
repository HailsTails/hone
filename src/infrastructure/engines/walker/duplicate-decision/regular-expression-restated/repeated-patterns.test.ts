import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./repeated-patterns.ts";

const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const ADDRESS: CheckAddressText = "duplicate-decision#regular-expression-restated";

const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/rules/typescript/duplicate-decision/regular-expression-restated",
  settingValues: {},
  settings: { module: "repeated-patterns.ts" },
} satisfies Omit<CheckBinding, "edition">;

const REPOSITORY = {
  readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
  disk: textsDisk({ root: "/repo", texts: {} }),
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Omit<WalkerRepository, "files">;

describe("regular expressions restated across files", () => {
  it("skips JavaScript source without reading it", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = repoPathSchema.parse("src/rows.js");
    assert(parsed.outcome === "ok");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: edition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const preparedFile = prepared.value.createFileCheck({ file, readText });

    expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "flags each file at its first use, naming the pattern as written and the other file",
      importSource: "const first = /\\w+/giu,\n  second = /\\w+/giu;\n",
      exportSource: "const words = /\\w+/ugi;\n",
      expected: [
        {
          check: ADDRESS,
          file: "src/import/rows.ts",
          anchor: { line: 1, column: 15 },
          snippet: "/\\w+/giu",
          specifics: { pattern: "/\\w+/giu" },
          alsoWrittenIn: { files: ["src/export/rows.ts"], more: 0 },
        },
        {
          check: ADDRESS,
          file: "src/export/rows.ts",
          anchor: { line: 1, column: 15 },
          snippet: "/\\w+/ugi",
          specifics: { pattern: "/\\w+/ugi" },
          alsoWrittenIn: { files: ["src/import/rows.ts"], more: 0 },
        },
      ],
    },
    {
      name: "leaves the same pattern with other flags",
      importSource: "const first = /\\w+/g,\n  second = /\\w+/g;\n",
      exportSource: "const words = /\\w+/gi;\n",
      expected: [],
    },
    {
      name: "flags a pattern with an escaped slash, reading its flags after the last slash",
      importSource: "const first = /a\\/bc/gu,\n  second = /a\\/bc/gu;\n",
      exportSource: "const words = /a\\/bc/ug;\n",
      expected: [
        {
          check: ADDRESS,
          file: "src/import/rows.ts",
          anchor: { line: 1, column: 15 },
          snippet: "/a\\/bc/gu",
          specifics: { pattern: "/a\\/bc/gu" },
          alsoWrittenIn: { files: ["src/export/rows.ts"], more: 0 },
        },
        {
          check: ADDRESS,
          file: "src/export/rows.ts",
          anchor: { line: 1, column: 15 },
          snippet: "/a\\/bc/ug",
          specifics: { pattern: "/a\\/bc/ug" },
          alsoWrittenIn: { files: ["src/import/rows.ts"], more: 0 },
        },
      ],
    },
    {
      name: "leaves another pattern that matches up to its escaped slash",
      importSource: "const first = /a\\/bc/g,\n  second = /a\\/bc/g;\n",
      exportSource: "const words = /a\\/cb/g;\n",
      expected: [],
    },
    {
      name: "leaves another pattern",
      importSource: "const first = /\\w+/g,\n  second = /\\w+/g;\n",
      exportSource: "const words = /\\d+/g;\n",
      expected: [],
    },
  ])("$name", ({ importSource, exportSource, expected }) => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const importFile = repoPathSchema.parse("src/import/rows.ts");
    const exportFile = repoPathSchema.parse("src/export/rows.ts");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: edition.value }],
      repository: { ...REPOSITORY, files: [importFile, exportFile] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const importCheck = prepared.value.createFileCheck({ file: importFile, readText: vi.fn() });
    const exportCheck = prepared.value.createFileCheck({ file: exportFile, readText: vi.fn() });
    assert(importCheck.outcome === "ok");
    assert(importCheck.value.kind === "syntax");
    assert(exportCheck.outcome === "ok");
    assert(exportCheck.value.kind === "syntax");
    const importTree = parsed.value.parse({ fileName: importFile, source: importSource });
    const exportTree = parsed.value.parse({ fileName: exportFile, source: exportSource });
    const importObservers = importCheck.value.createObservers({
      sourceFile: importTree,
      createAnchor: vi
        .fn()
        .mockReturnValueOnce({ line: 1, column: 15 })
        .mockReturnValueOnce({ line: 2, column: 16 }),
    });
    const exportObservers = exportCheck.value.createObservers({
      sourceFile: exportTree,
      createAnchor: vi.fn().mockReturnValue({ line: 1, column: 15 }),
    });
    assert(importObservers.readNode !== undefined);
    assert(exportObservers.readNode !== undefined);
    const [importStatement] = importTree.statements;
    const [exportStatement] = exportTree.statements;
    assert(syntaxApi.isVariableStatement(importStatement));
    assert(syntaxApi.isVariableStatement(exportStatement));
    const [first, second] = importStatement.declarationList.declarations;
    const [exported] = exportStatement.declarationList.declarations;
    assert(first.initializer !== undefined);
    assert(second.initializer !== undefined);
    assert(exported.initializer !== undefined);
    importObservers.readNode({ node: importStatement });
    importObservers.readNode({ node: first.initializer });
    importObservers.readNode({ node: second.initializer });
    importObservers.readHits();
    exportObservers.readNode({ node: exported.initializer });
    exportObservers.readHits();

    const hits = prepared.value.readHits();

    expect(hits).toEqual({ outcome: "ok", value: expected });
  });

  it("leaves a pattern its own file writes twice", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const file = repoPathSchema.parse("src/import/rows.ts");
    assert(parsed.outcome === "ok");
    const { syntaxApi } = parsed.value;
    const prepared = check.createPreparedCheck({
      bindings: [{ ...CLAUSE, edition: edition.value }],
      repository: { ...REPOSITORY, files: [file] },
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({ file, readText: vi.fn() });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "syntax");
    const tree = parsed.value.parse({
      fileName: file,
      source: "const first = /\\w+/g,\n  second = /\\w+/g;\n",
    });
    const observers = fileCheck.value.createObservers({ sourceFile: tree, createAnchor: vi.fn() });
    assert(observers.readNode !== undefined);
    const [statement] = tree.statements;
    assert(syntaxApi.isVariableStatement(statement));
    const [first, second] = statement.declarationList.declarations;
    assert(first.initializer !== undefined);
    assert(second.initializer !== undefined);
    observers.readNode({ node: first.initializer });
    observers.readNode({ node: second.initializer });
    observers.readHits();

    const hits = prepared.value.readHits();

    expect(hits).toEqual({ outcome: "ok", value: [] });
  });
});

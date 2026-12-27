import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerFile, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../runner/toolchain/typescript-toolchain.ts";
import { check } from "./boolean-signatures.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });
const parsed = await loadParsePort({
  peers: defaultTypeScriptPeers({
    installRoot: `${import.meta.dirname}/../../../../../..`,
    installForm: "source",
  }),
});

const FILE = "src/signatures.ts";
const ADDRESS: CheckAddressText = "boolean-in-a-signature#boolean-annotation";
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/boolean-in-a-signature/boolean-annotation",
  settingValues: {},
  settings: { module: "boolean-signatures.ts" },
} satisfies Omit<CheckBinding, "edition">;

const REPOSITORY = {
  readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
  disk: EMPTY_DISK,
  testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
} satisfies Omit<WalkerRepository, "files">;

describe("the typescript line", () => {
  it("loads TypeScript 6 from the development install", () => {
    assert(parsed.outcome === "ok");

    const version = parsed.value.syntaxApi.version;

    expect(version).toMatch(/^6\./);
  });
});

describe("existing authored boolean signatures", () => {
  it.each([
    { name: "TSX source", fileName: "src/view.tsx" },
    { name: "test source", fileName: "src/view.test.ts" },
    { name: "declaration source", fileName: "src/view.d.ts" },
    { name: "physical script", fileName: "scripts/task.ts" },
    { name: "nested root-only directory", fileName: "src/vendor/view.ts" },
  ])("admits $name without requesting text", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const preparedFile = prepared.value.createFileCheck({ file, readText });
    assert(preparedFile.outcome === "ok");
    assert(preparedFile.value.kind === "syntax");
    const { createObservers } = preparedFile.value;

    expect(preparedFile).toEqual({ outcome: "ok", value: { kind: "syntax", createObservers } });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    { name: "non-TypeScript union candidate", fileName: "src/view.test.js" },
    { name: "all-depth excluded directory", fileName: "src/node_modules/view.ts" },
    { name: "root-only excluded directory", fileName: "vendor/view.ts" },
  ])("excludes $name without requesting text", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    assert(parsed.outcome === "ok");

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository: {
        files: [file],
        readPresence: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
        readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const preparedFile = prepared.value.createFileCheck({ file, readText });

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "skipped" },
    });
    expect(readText).not.toHaveBeenCalled();
  });

  it("emits the authored parent return before its parameter using supplied anchors and no repository repeat", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository = { ...REPOSITORY, files: [filePath.value] };
    const source = "function f(flag: boolean): boolean {}\n";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 1, column: 11 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isFunctionDeclaration(declaration));
    const parameter = declaration.parameters[0];
    assert.isDefined(parameter);

    readNode({ node: declaration });
    readNode({ node: parameter });

    const hits = observers.readHits();

    const finished = prepared.value.readHits();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "function f(flag: boolean): boolean {} ",
      },
      { check: ADDRESS, anchor: { line: 1, column: 11 }, snippet: "flag: boolean): boolean {} " },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }], [{ position: 11 }]]);

    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("retains a boolean with both nullish members on an authored property signature", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository = { ...REPOSITORY, files: [filePath.value] };
    const source = "interface Input { enabled: boolean | null | undefined }";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isInterfaceDeclaration(declaration));
    const property = declaration.members[0];
    assert.isDefined(property);

    readNode({ node: property });

    const hits = observers.readHits();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "enabled: boolean | null | undefined }",
      },
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 18 });
  });

  it("retains explicit method and call-signature returns with a nullish boolean member", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository = { ...REPOSITORY, files: [filePath.value] };
    const source = "interface Factory { enabled(): boolean; (value): boolean | undefined; }";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isInterfaceDeclaration(declaration));
    const [method, callable] = declaration.members;
    assert.isDefined(method);
    assert.isDefined(callable);

    readNode({ node: method });
    readNode({ node: callable });

    const hits = observers.readHits();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "enabled(): boolean; (value): boolean | undefined; }",
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "(value): boolean | undefined; }",
      },
    ]);
    expect(createAnchor).toHaveBeenCalledTimes(2);
  });

  it.each([
    { name: "true literal", source: "function f(value: true) {}" },
    { name: "false literal", source: "function f(value: false) {}" },
    { name: "boolean literal union", source: "function f(value: true | false) {}" },
    { name: "boolean with another member", source: "function f(value: boolean | string) {}" },
    { name: "unresolved alias", source: "function f(value: Flag) {}" },
  ])("preserves the $name gap", ({ source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const repository = { ...REPOSITORY, files: [filePath.value] };
    const syntaxApi = parsed.value.syntaxApi;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isFunctionDeclaration(declaration));
    const parameter = declaration.parameters[0];
    assert.isDefined(parameter);

    readNode({ node: parameter });

    const hits = observers.readHits();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "does not infer returns from JSDoc or runtime values",
      source: "/** @returns {boolean} */\nfunction f(value) { return true; }",
    },
    {
      name: "retains the type-predicate return exception",
      source: "function isItem(value): value is Item { return true; }",
    },
  ])("$name", ({ source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const repository = { ...REPOSITORY, files: [filePath.value] };
    const syntaxApi = parsed.value.syntaxApi;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isFunctionDeclaration(declaration));

    readNode({ node: declaration });

    const hits = observers.readHits();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });

  it("preserves the exact eighty-character newline and ellipsis policy", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository = { ...REPOSITORY, files: [filePath.value] };
    const source =
      "function f(): boolean {}\n0123456789012345678901234567890123456789012345678901234567890123456789";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;

    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.createFileCheck({ file: filePath.value, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const createAnchor = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.createObservers({ sourceFile: tree, createAnchor });
    const { readNode } = observers;
    assert.isDefined(readNode);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isFunctionDeclaration(declaration));

    readNode({ node: declaration });

    const hits = observers.readHits();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet:
          "function f(): boolean {} 0123456789012345678901234567890123456789012345678901234…",
      },
    ]);
  });
});

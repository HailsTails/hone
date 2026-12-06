import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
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

const FILE = repoPathOf("src/signatures.ts");
const ADDRESS: CheckAddressText = "boolean-in-a-signature#boolean-annotation";
const CLAUSE = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/CD-43",
  checkSettings: {},
  settings: { module: "boolean-signatures.ts" },
} satisfies Omit<CheckBinding, "edition">;

describe("the typescript line", () => {
  it("loads TypeScript 6 from the development install", () => {
    assert(parsed.outcome === "ok");

    const version = parsed.value.syntaxApi.version;

    expect(version).toMatch(/^6\./);
  });
});

describe("CD43 existing authored boolean signatures", () => {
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
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        exists: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const preparedFile = prepared.value.prepareFile({ file, readText });

    expect(preparedFile).toMatchObject({
      outcome: "ok",
      value: { kind: "syntax" },
    });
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
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository: {
        files: [file],
        exists: vi.fn().mockReturnValue("present"),
        disk: EMPTY_DISK,
        testFiles: {
          suffixes: ["test", "spec"],
          folders: [],
          integrationSuffixes: ["integration"],
        },
      },
      syntaxApi: parsed.value.syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();

    const preparedFile = prepared.value.prepareFile({ file, readText });

    expect(preparedFile).toEqual({
      outcome: "ok",
      value: { kind: "skipped" },
    });
    expect(readText).not.toHaveBeenCalled();
  });

  it("emits the authored parent return before its parameter using supplied anchors and no repository repeat", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository: WalkerRepository = {
      files: [FILE],
      exists: vi.fn<WalkerRepository["exists"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    };
    const source = "function f(flag: boolean): boolean {}\n";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.prepareFile({ file: FILE, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const anchorAt = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 1, column: 11 });
    const observers = file.value.begin({ sourceFile: tree, anchorAt });
    const { enter } = observers;
    assert.isDefined(enter);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isFunctionDeclaration(declaration));
    const parameter = declaration.parameters[0];
    assert.isDefined(parameter);

    enter({ node: declaration });
    enter({ node: parameter });
    const hits = observers.finish();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "function f(flag: boolean): boolean {} ",
      },
      { check: ADDRESS, anchor: { line: 1, column: 11 }, snippet: "flag: boolean): boolean {} " },
    ]);
    expect(anchorAt.mock.calls).toEqual([[{ position: 0 }], [{ position: 11 }]]);

    const finished = prepared.value.finish();

    expect(finished).toEqual({ outcome: "ok", value: [] });
  });

  it("retains a boolean with both nullish members on an authored property signature", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository: WalkerRepository = {
      files: [FILE],
      exists: vi.fn<WalkerRepository["exists"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    };
    const source = "interface Input { enabled: boolean | null | undefined }";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.prepareFile({ file: FILE, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const anchorAt = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.begin({ sourceFile: tree, anchorAt });
    const { enter } = observers;
    assert.isDefined(enter);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isInterfaceDeclaration(declaration));
    const property = declaration.members[0];
    assert.isDefined(property);

    enter({ node: property });
    const hits = observers.finish();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "enabled: boolean | null | undefined }",
      },
    ]);
    expect(anchorAt).toHaveBeenCalledExactlyOnceWith({ position: 18 });
  });

  it("retains explicit method and call-signature returns with a nullish boolean member", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository: WalkerRepository = {
      files: [FILE],
      exists: vi.fn<WalkerRepository["exists"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    };
    const source = "interface Factory { enabled(): boolean; (value): boolean | undefined; }";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.prepareFile({ file: FILE, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const anchorAt = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.begin({ sourceFile: tree, anchorAt });
    const { enter } = observers;
    assert.isDefined(enter);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isInterfaceDeclaration(declaration));
    const [method, callable] = declaration.members;
    assert.isDefined(method);
    assert.isDefined(callable);

    enter({ node: method });
    enter({ node: callable });
    const hits = observers.finish();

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
    expect(anchorAt).toHaveBeenCalledTimes(2);
  });

  it.each([
    { name: "true literal", source: "function f(value: true) {}" },
    { name: "false literal", source: "function f(value: false) {}" },
    { name: "boolean literal union", source: "function f(value: true | false) {}" },
    { name: "boolean with another member", source: "function f(value: boolean | string) {}" },
    { name: "unresolved alias", source: "function f(value: Flag) {}" },
  ])("preserves the $name gap", ({ source }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const repository: WalkerRepository = {
      files: [FILE],
      exists: vi.fn<WalkerRepository["exists"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    };
    const syntaxApi = parsed.value.syntaxApi;
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.prepareFile({ file: FILE, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const anchorAt = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.begin({ sourceFile: tree, anchorAt });
    const { enter } = observers;
    assert.isDefined(enter);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isFunctionDeclaration(declaration));
    const parameter = declaration.parameters[0];
    assert.isDefined(parameter);

    enter({ node: parameter });
    const hits = observers.finish();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([]);
    expect(anchorAt).not.toHaveBeenCalled();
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
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    assert(parsed.outcome === "ok");
    const repository: WalkerRepository = {
      files: [FILE],
      exists: vi.fn<WalkerRepository["exists"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    };
    const syntaxApi = parsed.value.syntaxApi;
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.prepareFile({ file: FILE, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const anchorAt = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.begin({ sourceFile: tree, anchorAt });
    const { enter } = observers;
    assert.isDefined(enter);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isFunctionDeclaration(declaration));

    enter({ node: declaration });
    const hits = observers.finish();

    expect(readText).not.toHaveBeenCalled();
    expect(hits).toEqual([]);
    expect(anchorAt).not.toHaveBeenCalled();
  });

  it("preserves the exact eighty-character newline and ellipsis policy", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const repository: WalkerRepository = {
      files: [FILE],
      exists: vi.fn<WalkerRepository["exists"]>().mockReturnValue("present"),
      disk: EMPTY_DISK,
      testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    };
    const source =
      "function f(): boolean {}\n0123456789012345678901234567890123456789012345678901234567890123456789";
    assert(parsed.outcome === "ok");
    const syntaxApi = parsed.value.syntaxApi;
    const prepared = check.prepare({
      bindings: [{ ...CLAUSE, edition: firstEdition.value }],
      repository,
      syntaxApi,
    });
    assert(prepared.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });
    const file = prepared.value.prepareFile({ file: FILE, readText });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = syntaxApi.createSourceFile(FILE, source, syntaxApi.ScriptTarget.Latest, true);
    const anchorAt = vi
      .fn<(request: { readonly position: number }) => Anchor>()
      .mockReturnValue({ line: 3, column: 2 });
    const observers = file.value.begin({ sourceFile: tree, anchorAt });
    const { enter } = observers;
    assert.isDefined(enter);
    const declaration = tree.statements[0];
    assert.isDefined(declaration);
    assert(syntaxApi.isFunctionDeclaration(declaration));

    enter({ node: declaration });
    const hits = observers.finish();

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

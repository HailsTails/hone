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
import type { PreparedWalkerCheck } from "../../runner/pieces/walker-piece.ts";
import {
  defaultTypeScriptModules,
  type SyntaxNode,
  type SyntaxTree,
} from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./cast-expressions.ts";

const EMPTY_DISK = textsDisk({ root: "/repo", texts: {} });

const FILE = "src/casts.ts";
const ADDRESS: CheckAddressText = "claimed-type#unlisted-cast-site";
const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();
const BINDING = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/claimed-type/unlisted-cast-site",
  settingValues: {},
  settings: { module: "cast-expressions.ts" },
} satisfies Omit<CheckBinding, "edition">;

const statementCast = (request: {
  readonly tree: SyntaxTree;
  readonly index: number;
}): SyntaxNode =>
  request.tree
    .getChildAt(0, request.tree)
    .getChildAt(request.index, request.tree)
    .getChildAt(0, request.tree);

const prepareSourceFile = (request: {
  readonly file: RepoPath;
  readonly prepared: PreparedWalkerCheck;
  readonly source: string;
}) =>
  request.prepared.createFileCheck({
    file: request.file,
    readText: vi.fn().mockReturnValue({ outcome: "ok", value: request.source }),
  });

const parseSource = (source: string): SyntaxTree =>
  SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true);

const createAnchorAt = () =>
  vi
    .fn<(request: { readonly position: number }) => Anchor>()
    .mockReturnValue({ line: 3, column: 2 });

describe("existing cast capability", () => {
  it.each([
    {
      name: "all-depth excluded directory",
      fileName: "src/node_modules/example.ts",
    },
    { name: "root-only excluded directory", fileName: "vendor/example.ts" },
    { name: "non-TypeScript union candidate", fileName: "src/example.test.js" },
  ])("skips $name", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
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
    const readText = vi.fn().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file, detail: "unexpected read" },
    });

    const selected = prepared.value.createFileCheck({ file, readText });

    expect(selected).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    expect(readText).not.toHaveBeenCalled();
  });

  it.each([
    { name: "nested root-only directory", fileName: "src/vendor/example.ts" },
    { name: "TSX source", fileName: "src/example.tsx" },
    { name: "test source", fileName: "src/example.test.ts" },
    { name: "test helper source", fileName: "tests/test-support.ts" },
    { name: "proof script source", fileName: "scripts/install-proof-plan.ts" },
  ])("preserves source-family eligibility for $name", ({ fileName }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const file = repoPathSchema.parse(fileName);
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition: firstEdition.value }],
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
    const readText = vi.fn().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file, detail: "unexpected read" },
    });

    const selected = prepared.value.createFileCheck({ file, readText });
    assert(selected.outcome === "ok");
    assert(selected.value.kind === "syntax");
    const { createObservers } = selected.value;

    expect(selected).toEqual({ outcome: "ok", value: { kind: "syntax", createObservers } });
    expect(readText).not.toHaveBeenCalled();
  });

  it("emits an arbitrary cast with its owned check, supplied anchor and eighty-character snippet", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source =
      "rawText as Category;\nconst description = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz';\n";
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const cast = statementCast({ tree, index: 0 });

    readNode({ node: cast });

    const observations = readHits();

    expect(observations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet:
          "rawText as Category; const description = 'abcdefghijklmnopqrstuvwxyzabcdefghijkl…",
      },
    ]);
    expect(createAnchor).toHaveBeenCalledExactlyOnceWith({ position: 0 });
  });

  it("returns every violating observation in its supplied order", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "rawText as Category;\n<Category>other;\n";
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const first = statementCast({ tree, index: 0 });
    const second = statementCast({ tree, index: 1 });
    createAnchor
      .mockReturnValueOnce({ line: 1, column: 0 })
      .mockReturnValueOnce({ line: 2, column: 0 });

    readNode({ node: first });
    readNode({ node: second });

    const observations = readHits();

    expect(observations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 1, column: 0 },
        snippet: "rawText as Category; <Category>other; ",
      },
      { check: ADDRESS, anchor: { line: 2, column: 0 }, snippet: "<Category>other; " },
    ]);
    expect(createAnchor.mock.calls).toEqual([[{ position: 0 }], [{ position: 21 }]]);
  });

  it("retains the existing angle-bracket type assertion predicate", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "<Category>rawText;\n";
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const cast = statementCast({ tree, index: 0 });

    readNode({ node: cast });

    const observations = readHits();

    expect(observations).toEqual([
      { check: ADDRESS, anchor: { line: 3, column: 2 }, snippet: "<Category>rawText; " },
    ]);
  });

  it("permits only const assertions, flagging unknown widenings, package names, indexed types and arrays alike", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source =
      "candidate as unknown;\n'permitted' as const;\nschema as Schema;\njsonSchema as Tool['inputSchema'];\nallResult.value as ReadonlyArray<RowShape>;\nimport type { ZodObject as Schema } from 'zod/v4';\n";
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);

    readNode({ node: statementCast({ tree, index: 0 }) });
    readNode({ node: statementCast({ tree, index: 1 }) });
    readNode({ node: statementCast({ tree, index: 2 }) });
    readNode({ node: statementCast({ tree, index: 3 }) });
    readNode({ node: statementCast({ tree, index: 4 }) });

    const observations = readHits();

    expect(observations).toHaveLength(4);
    expect(createAnchor.mock.calls).toEqual([
      [{ position: 0 }],
      [{ position: 44 }],
      [{ position: 62 }],
      [{ position: 97 }],
    ]);
  });

  it.each([
    { name: "an as const assertion", source: "MODES as const;\n" },
    { name: "an angle-bracket const assertion", source: "<const>MODES;\n" },
  ])("permits $name", ({ source }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);

    readNode({ node: statementCast({ tree, index: 0 }) });

    const observations = readHits();

    expect(observations).toEqual([]);
  });

  it.each([
    {
      name: "an as widening",
      source: "candidate as unknown;\n",
      snippet: "candidate as unknown; ",
    },
    {
      name: "an angle-bracket widening",
      source: "<unknown>candidate;\n",
      snippet: "<unknown>candidate; ",
    },
  ])("flags $name to unknown", ({ source, snippet }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);

    readNode({ node: statementCast({ tree, index: 0 }) });

    const observations = readHits();

    expect(observations).toEqual([{ check: ADDRESS, anchor: { line: 3, column: 2 }, snippet }]);
  });

  it("flags a double cast through unknown as its own form, and its unknown half", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "rows as unknown as ReadonlyArray<RowShape>;\n";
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const outer = statementCast({ tree, index: 0 });

    readNode({ node: outer });
    readNode({ node: outer.getChildAt(0, tree) });

    const observations = readHits();

    expect(observations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "rows as unknown as ReadonlyArray<RowShape>; ",
        remedy: { form: "a-cast-through-unknown" },
      },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "rows as unknown as ReadonlyArray<RowShape>; ",
      },
    ]);
  });

  it("leaves every cast whose type carries any to cast-to-any, including one nested in a multi-argument generic", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = "candidate as any;\ncandidate as Map<string, any>;\n";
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const anyCast = statementCast({ tree, index: 0 });
    const genericCast = statementCast({ tree, index: 1 });

    readNode({ node: anyCast });
    readNode({ node: genericCast });

    const observations = readHits();

    expect(observations).toEqual([]);
    expect(createAnchor).not.toHaveBeenCalled();
  });
});

describe("unlisted-cast-site edition 2", () => {
  it("reports each cast's target type as written by the printer", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = "rows as ReadonlyArray< RowShape >;\n";
    const prepared = check.createPreparedCheck({
      bindings: [
        {
          ...BINDING,
          edition: secondEdition.value,
          findingSpecificsFrom: { "target-type": secondEdition.value },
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);

    readNode({ node: statementCast({ tree, index: 0 }) });

    const observations = readHits();

    expect(observations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "rows as ReadonlyArray< RowShape >; ",
        specifics: { "target-type": "ReadonlyArray<RowShape>" },
      },
    ]);
  });

  it("reports no target type under edition 2 when its binding names no edition its target type comes from", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = "rows as RowShape;\n";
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);

    readNode({ node: statementCast({ tree, index: 0 }) });

    const observations = readHits();

    expect(observations).toEqual([
      { check: ADDRESS, anchor: { line: 3, column: 2 }, snippet: "rows as RowShape; " },
    ]);
  });

  it("reports a cast through unknown as one finding whose target is the outer type", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = "rows as unknown as ReadonlyArray<RowShape>;\n";
    const prepared = check.createPreparedCheck({
      bindings: [
        {
          ...BINDING,
          edition: secondEdition.value,
          findingSpecificsFrom: { "target-type": secondEdition.value },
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const outer = statementCast({ tree, index: 0 });

    readNode({ node: outer });
    readNode({ node: outer.getChildAt(0, tree) });

    const observations = readHits();

    expect(observations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "rows as unknown as ReadonlyArray<RowShape>; ",
        remedy: { form: "a-cast-through-unknown" },
        specifics: { "target-type": "ReadonlyArray<RowShape>" },
      },
    ]);
  });

  it("reports nothing for the unknown half of a cast through unknown to any, which cast-to-any judges", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = "rows as unknown as any;\n";
    const prepared = check.createPreparedCheck({
      bindings: [
        {
          ...BINDING,
          edition: secondEdition.value,
          findingSpecificsFrom: { "target-type": secondEdition.value },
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);
    const outer = statementCast({ tree, index: 0 });

    readNode({ node: outer });
    readNode({ node: outer.getChildAt(0, tree) });

    const observations = readHits();

    expect(observations).toEqual([]);
  });
  it("reports a plain widening to unknown with the target unknown", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = "candidate as unknown;\n";
    const prepared = check.createPreparedCheck({
      bindings: [
        {
          ...BINDING,
          edition: secondEdition.value,
          findingSpecificsFrom: { "target-type": secondEdition.value },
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);

    readNode({ node: statementCast({ tree, index: 0 }) });

    const observations = readHits();

    expect(observations).toEqual([
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "candidate as unknown; ",
        specifics: { "target-type": "unknown" },
      },
    ]);
  });

  it("reports by each binding's own edition when both are selected", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const source = "rawText as Category;\n";
    const prepared = check.createPreparedCheck({
      bindings: [
        {
          ...BINDING,
          edition: firstEdition.value,
          findingSpecificsFrom: { "target-type": secondEdition.value },
        },
        {
          ...BINDING,
          edition: secondEdition.value,
          findingSpecificsFrom: { "target-type": secondEdition.value },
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
    const file = prepareSourceFile({ file: filePath.value, prepared: prepared.value, source });
    assert(file.outcome === "ok");
    assert(file.value.kind === "syntax");
    const tree = parseSource(source);
    const createAnchor = createAnchorAt();
    const { readNode, readHits } = file.value.createObservers({ sourceFile: tree, createAnchor });
    assert.isDefined(readNode);

    readNode({ node: statementCast({ tree, index: 0 }) });

    const observations = readHits();

    expect(observations).toEqual([
      { check: ADDRESS, anchor: { line: 3, column: 2 }, snippet: "rawText as Category; " },
      {
        check: ADDRESS,
        anchor: { line: 3, column: 2 },
        snippet: "rawText as Category; ",
        specifics: { "target-type": "Category" },
      },
    ]);
  });
});

import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../domain/finding/anchor.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import { observeWalkerFile } from "./observe-walker-file.ts";
import type { CodeLine } from "./pieces/code-text.ts";
import type { PieceHit, SourceObservers, WalkerFile } from "./pieces/walker-piece.ts";
import type { LoadedPreparedWalkerCheck, PreparedWalkerPiece } from "./prepare-walker-pieces.ts";
import {
  defaultTypeScriptModules,
  type SyntaxNode,
  type SyntaxTree,
  type TypeScriptParsePort,
} from "./toolchain/typescript-parse.ts";
import { defaultTypeScriptPeers, loadParsePort } from "./toolchain/typescript-toolchain.ts";

const FILE = "src/example.tsx";
const SOURCE = "{ { /* note */ } }\n";
const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();
const TREE = SYNTAX_API.createSourceFile(FILE, SOURCE, SYNTAX_API.ScriptTarget.Latest, true);
const OUTER_BLOCK = TREE.getChildAt(0, TREE).getChildAt(0, TREE);
const INNER_BLOCK = OUTER_BLOCK.getChildAt(1, TREE).getChildAt(0, TREE);

const FIRST_CLAUSE = {
  address: "example#first-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/XX-1",
  checkSettings: {},
  settings: { module: "first.ts" },
} satisfies Omit<CheckBinding, "edition">;
const SECOND_CLAUSE = {
  address: "example#second-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/XX-1",
  checkSettings: {},
  settings: { module: "second.ts" },
} satisfies Omit<CheckBinding, "edition">;
const THIRD_CLAUSE = {
  address: "example#third-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/mechanisms/audit/XX-1",
  checkSettings: {},
  settings: { module: "third.ts" },
} satisfies Omit<CheckBinding, "edition">;
const FIRST_HIT: PieceHit = {
  check: FIRST_CLAUSE.address,
  anchor: { line: 1, column: 2 },
  snippet: "first",
};
const SECOND_HIT: PieceHit = {
  check: SECOND_CLAUSE.address,
  anchor: { line: 1, column: 4 },
  snippet: "second",
};
const THIRD_HIT: PieceHit = {
  check: THIRD_CLAUSE.address,
  anchor: { line: 1, column: 15 },
  snippet: "third",
};

const preparedPiece = (request: {
  readonly modulePath: string;
  readonly bindings: readonly CheckBinding[];
  readonly prepareFile: LoadedPreparedWalkerCheck["prepareFile"];
}): PreparedWalkerPiece => ({
  modulePath: request.modulePath,
  bindings: request.bindings,
  check: {
    prepareFile: request.prepareFile,
    finish: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
  },
});

const createCodeLinesPiece = (request: {
  readonly modulePath: string;
  readonly binding: CheckBinding;
  readonly hit: PieceHit;
  readonly received: (codeLines: readonly CodeLine[]) => void;
}): PreparedWalkerPiece =>
  preparedPiece({
    modulePath: request.modulePath,
    bindings: [request.binding],
    prepareFile: () => ({
      outcome: "ok",
      value: {
        kind: "code-lines",
        finish: ({ codeLines }: { readonly codeLines: readonly CodeLine[] }) => {
          request.received(codeLines);
          return [request.hit];
        },
      },
    }),
  });

const parseFixture = (): TypeScriptParsePort => ({
  syntaxApi: SYNTAX_API,
  parse: vi.fn<TypeScriptParsePort["parse"]>().mockReturnValue(TREE),
  children: vi
    .fn<TypeScriptParsePort["children"]>()
    .mockReturnValueOnce([OUTER_BLOCK, TREE.endOfFileToken])
    .mockReturnValueOnce([INNER_BLOCK])
    .mockReturnValue([]),
});

const createObservationStream = () => {
  const observe = vi.fn();
  const createObservers = (request: {
    readonly label: string;
    readonly hits: readonly PieceHit[];
  }): SourceObservers => ({
    enter: ({ node }) => {
      observe({ piece: request.label, phase: "enter", node });
    },
    leave: ({ node }) => {
      observe({ piece: request.label, phase: "leave", node });
    },
    comment: ({ range }) => {
      observe({ piece: request.label, phase: "comment", range });
    },
    finish: () => {
      observe({ piece: request.label, phase: "finish" });
      return request.hits;
    },
  });
  return { observe, createObservers };
};

const documentedSourceFixture = (): {
  readonly source: string;
  readonly tree: SyntaxTree;
  readonly statement: SyntaxNode;
  readonly declarations: SyntaxNode;
  readonly declaration: SyntaxNode;
  readonly identifier: SyntaxNode;
  readonly objectLiteral: SyntaxNode;
  readonly parse: TypeScriptParsePort;
} => {
  const source = "/** @type {{ flag: boolean }} */\r\nconst value = {};\r\n";
  const tree = SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true);
  const statement = tree.getChildAt(0, tree).getChildAt(0, tree);
  const declarations = statement.getChildAt(1, tree);
  const declaration = declarations.getChildAt(1, tree).getChildAt(0, tree);
  const identifier = declaration.getChildAt(0, tree);
  const objectLiteral = declaration.getChildAt(2, tree);
  const children = vi
    .fn<TypeScriptParsePort["children"]>()
    .mockReturnValueOnce([statement, tree.endOfFileToken])
    .mockReturnValueOnce([declarations])
    .mockReturnValueOnce([declaration])
    .mockReturnValueOnce([identifier, objectLiteral])
    .mockReturnValue([]);
  return {
    source,
    tree,
    statement,
    declarations,
    declaration,
    identifier,
    objectLiteral,
    parse: {
      syntaxApi: SYNTAX_API,
      parse: vi.fn().mockReturnValue(tree),
      children,
    },
  };
};

const createSharedSourcePieces = (request: { readonly edition: Edition }) => {
  const { observe, createObservers } = createObservationStream();
  const recordAnchor = vi.fn<(anchor: Anchor) => void>();
  const recordSource = vi.fn<(request: { readonly sourceFile: SyntaxTree }) => void>();
  const first = preparedPiece({
    modulePath: "first.ts",
    bindings: [{ ...FIRST_CLAUSE, edition: request.edition }],
    prepareFile: () => ({
      outcome: "ok",
      value: {
        kind: "syntax",
        begin: ({
          sourceFile,
          anchorAt,
        }: {
          readonly sourceFile: SyntaxTree;
          readonly anchorAt: (request: { readonly position: number }) => Anchor;
        }) => {
          recordSource({ sourceFile });
          recordAnchor(anchorAt({ position: 15 }));
          return createObservers({ label: "first", hits: [FIRST_HIT] });
        },
      },
    }),
  });
  const complete = preparedPiece({
    modulePath: "second.ts",
    bindings: [{ ...SECOND_CLAUSE, edition: request.edition }],
    prepareFile: vi
      .fn()
      .mockReturnValue({ outcome: "ok", value: { kind: "complete", hits: [SECOND_HIT] } }),
  });
  const third = preparedPiece({
    modulePath: "third.ts",
    bindings: [{ ...THIRD_CLAUSE, edition: request.edition }],
    prepareFile: () => ({
      outcome: "ok",
      value: {
        kind: "syntax",
        begin: () => createObservers({ label: "third", hits: [THIRD_HIT] }),
      },
    }),
  });
  return { observe, recordAnchor, recordSource, first, complete, third };
};

it("loads TypeScript 6 from the development install", async () => {
  const loaded = await loadParsePort({
    peers: defaultTypeScriptPeers({
      installRoot: `undefined/../../../../..`,
      installForm: "source",
    }),
  });

  expect(loaded).toMatchObject({
    outcome: "ok",
    value: { syntaxApi: { version: expect.stringMatching(/^6\./) } },
  });
});

describe("observeWalkerFile", () => {
  it("completes path-only pieces and skips ineligible pieces without reading or parsing input", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file: filePath.value, detail: "unexpected read" },
    });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: vi
        .fn()
        .mockReturnValue({ outcome: "ok", value: { kind: "complete", hits: [FIRST_HIT] } }),
    });
    const skipped = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_CLAUSE, edition: firstEdition.value }],
      prepareFile: vi.fn().mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
    });
    const parse = parseFixture();

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first, skipped],
      parse,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [{ ...FIRST_HIT, file: FILE }],
        nativeExceptions: [],
        applicable: [FIRST_CLAUSE.address],
        inapplicable: [SECOND_CLAUSE.address],
      },
    });
    expect(readText).not.toHaveBeenCalled();
    expect(parse.parse).not.toHaveBeenCalled();
    expect(parse.children).not.toHaveBeenCalled();
  });

  it("preserves an explicit prepareFile failure without reading or beginning syntax", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    const begin = vi.fn().mockReturnValue({ finish: () => [] });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: vi.fn().mockReturnValue({
        outcome: "failed",
        error: { kind: "team-config-unloadable", detail: "invalid piece configuration" },
      }),
    });
    const second = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_CLAUSE, edition: firstEdition.value }],
      prepareFile: vi.fn().mockReturnValue({ outcome: "ok", value: { kind: "syntax", begin } }),
    });
    const parse = parseFixture();

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first, second],
      parse,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: { kind: "team-config-unloadable", detail: "invalid piece configuration" },
    });
    expect(readText).not.toHaveBeenCalled();
    expect(parse.parse).not.toHaveBeenCalled();
    expect(begin).not.toHaveBeenCalled();
  });

  it("reuses text across complete pieces, excludes skipped bindings and emits every complete hit without parsing", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondClause: CheckBinding = { ...SECOND_CLAUSE, edition: firstEdition.value };
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: SOURCE,
    });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }, secondClause],
      prepareFile: ({ readText: read }) => {
        read();
        read();
        return { outcome: "ok", value: { kind: "complete", hits: [FIRST_HIT, SECOND_HIT] } };
      },
    });
    const skipped = preparedPiece({
      modulePath: "skipped.ts",
      bindings: [secondClause],
      prepareFile: vi.fn().mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
    });
    const third = preparedPiece({
      modulePath: "third.ts",
      bindings: [{ ...THIRD_CLAUSE, edition: firstEdition.value }],
      prepareFile: ({ readText: read }) => {
        read();
        return { outcome: "ok", value: { kind: "complete", hits: [THIRD_HIT] } };
      },
    });
    const parse = parseFixture();

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first, skipped, third],
      parse,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          { ...FIRST_HIT, file: FILE },
          { ...SECOND_HIT, file: FILE },
          { ...THIRD_HIT, file: FILE },
        ],
        nativeExceptions: [],
        applicable: [FIRST_CLAUSE.address, SECOND_CLAUSE.address, THIRD_CLAUSE.address],
        inapplicable: [SECOND_CLAUSE.address],
      },
    });
    expect(readText).toHaveBeenCalledTimes(1);
    expect(parse.parse).not.toHaveBeenCalled();
    expect(parse.children).not.toHaveBeenCalled();
    expect(skipped.check.prepareFile).toHaveBeenCalledTimes(1);
    expect(first.check.finish).not.toHaveBeenCalled();
    expect(third.check.finish).not.toHaveBeenCalled();
  });

  it("shares one parse, finishes sources and assembles piece-ordered hits", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    const { recordAnchor, recordSource, first, complete, third } = createSharedSourcePieces({
      edition: firstEdition.value,
    });
    const parse = parseFixture();

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first, complete, third],
      parse,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          { ...FIRST_HIT, file: FILE },
          { ...SECOND_HIT, file: FILE },
          { ...THIRD_HIT, file: FILE },
        ],
        nativeExceptions: [],
        applicable: [FIRST_CLAUSE.address, SECOND_CLAUSE.address, THIRD_CLAUSE.address],
        inapplicable: [],
      },
    });
    expect(readText).toHaveBeenCalledTimes(1);
    expect(parse.parse).toHaveBeenCalledExactlyOnceWith({
      fileName: FILE,
      source: SOURCE,
    });
    expect(recordSource.mock.calls).toEqual([[{ sourceFile: TREE }]]);
    expect(recordAnchor.mock.calls).toEqual([[{ line: 1, column: 15 }]]);
  });

  it("streams nested semantic observations once per piece, with comments deduplicated", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    const { observe, first, complete, third } = createSharedSourcePieces({
      edition: firstEdition.value,
    });
    const parse = parseFixture();

    observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first, complete, third],
      parse,
      escapes: [],
    });

    expect(observe.mock.calls).toEqual([
      [{ piece: "first", phase: "enter", node: TREE }],
      [{ piece: "third", phase: "enter", node: TREE }],
      [{ piece: "first", phase: "enter", node: OUTER_BLOCK }],
      [{ piece: "third", phase: "enter", node: OUTER_BLOCK }],
      [{ piece: "first", phase: "enter", node: INNER_BLOCK }],
      [{ piece: "third", phase: "enter", node: INNER_BLOCK }],
      [{ piece: "first", phase: "comment", range: expect.objectContaining({ pos: 4, end: 14 }) }],
      [{ piece: "third", phase: "comment", range: expect.objectContaining({ pos: 4, end: 14 }) }],
      [{ piece: "first", phase: "leave", node: INNER_BLOCK }],
      [{ piece: "third", phase: "leave", node: INNER_BLOCK }],
      [{ piece: "first", phase: "leave", node: OUTER_BLOCK }],
      [{ piece: "third", phase: "leave", node: OUTER_BLOCK }],
      [{ piece: "first", phase: "enter", node: TREE.endOfFileToken }],
      [{ piece: "third", phase: "enter", node: TREE.endOfFileToken }],
      [{ piece: "first", phase: "leave", node: TREE.endOfFileToken }],
      [{ piece: "third", phase: "leave", node: TREE.endOfFileToken }],
      [{ piece: "first", phase: "leave", node: TREE }],
      [{ piece: "third", phase: "leave", node: TREE }],
      [{ piece: "first", phase: "finish" }],
      [{ piece: "third", phase: "finish" }],
    ]);
    expect(first.check.finish).not.toHaveBeenCalled();
    expect(third.check.finish).not.toHaveBeenCalled();
  });

  it("caches a failed text read and returns its affected-input failure before parsing or beginning syntax", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file: filePath.value, detail: "EACCES" },
    });
    const begin = vi.fn().mockReturnValue({ finish: () => [] });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: ({ readText: read }) => {
        read();
        read();
        return { outcome: "ok", value: { kind: "syntax", begin } };
      },
    });
    const parse = parseFixture();

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", file: FILE, detail: "EACCES" },
    });
    expect(readText).toHaveBeenCalledTimes(1);
    expect(parse.parse).not.toHaveBeenCalled();
    expect(begin).not.toHaveBeenCalled();
    expect(first.check.finish).not.toHaveBeenCalled();
  });

  it.each([
    {
      boundary: "prepareFile",
      prepareFile: () => ({ outcome: "ok", value: { kind: "unknown" } }),
    },
    {
      boundary: "begin",
      prepareFile: () => ({
        outcome: "ok",
        value: { kind: "syntax", begin: () => ({ finish: "finish" }) },
      }),
    },
    {
      boundary: "source finish",
      prepareFile: () => ({
        outcome: "ok",
        value: { kind: "syntax", begin: () => ({ finish: () => ({ hits: [] }) }) },
      }),
    },
  ])("refuses malformed actual output from $boundary as piece-invalid", ({ prepareFile }) => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile,
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: FIRST_CLAUSE.pieceRoot,
        detail: expect.any(String),
      },
    });
  });

  it.each(["enter", "leave", "comment", "finish"])(
    "refuses a non-function %s observer as piece-invalid naming the observer",
    (observer) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const first = preparedPiece({
        modulePath: "first.ts",
        bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
        prepareFile: () => ({
          outcome: "ok",
          value: { kind: "syntax", begin: () => ({ finish: () => [], [observer]: 7 }) },
        }),
      });
      const readText = vi
        .fn<WalkerFile["readText"]>()
        .mockReturnValue({ outcome: "ok", value: SOURCE });

      const observed = observeWalkerFile({
        file: { file: filePath.value, readText },
        pieces: [first],
        parse: parseFixture(),
        escapes: [],
      });

      expect(observed).toEqual({
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: FIRST_CLAUSE.pieceRoot,
          detail: expect.stringContaining("Invalid input: expected function, received number"),
        },
      });
      expect(observed).toHaveProperty("error.detail", expect.stringContaining(observer));
    },
  );

  it("hands each observer the node the walk is visiting and publishes what finish returns", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const entered = vi.fn();
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: () => ({
        outcome: "ok",
        value: { kind: "syntax", begin: () => ({ enter: entered, finish: () => [FIRST_HIT] }) },
      }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse: parseFixture(),
      escapes: [],
    });

    expect(entered).toHaveBeenCalledWith({ node: expect.objectContaining({ pos: 0 }) });
    expect(observed.outcome).toBe("ok");
  });

  it("attributes a thrown observer to its piece and does not publish source completion", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const finish = vi.fn().mockReturnValue([FIRST_HIT]);
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: () => ({
        outcome: "ok",
        value: {
          kind: "syntax",
          begin: () => ({
            enter: () => assert.fail("observer failed"),
            finish,
          }),
        },
      }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: FIRST_CLAUSE.pieceRoot,
        detail: "observer failed",
      },
    });
    expect(finish).not.toHaveBeenCalled();
  });

  it("attributes a parser failure to the affected file before beginning any source observer", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const begin = vi.fn().mockReturnValue({ finish: () => [] });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: () => ({ outcome: "ok", value: { kind: "syntax", begin } }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    const parse: TypeScriptParsePort = {
      ...parseFixture(),
      parse: () => assert.fail("parser failed"),
    };

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: { kind: "file-unparseable", file: FILE, detail: "parser failed" },
    });
    expect(begin).not.toHaveBeenCalled();
  });

  it("gives every code-lines piece the same code lines of the parsed file and publishes their hits", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = 'const a = "b";';
    const tree = SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true);
    const parse: TypeScriptParsePort = {
      syntaxApi: SYNTAX_API,
      parse: vi.fn<TypeScriptParsePort["parse"]>().mockReturnValue(tree),
      children: vi.fn<TypeScriptParsePort["children"]>().mockReturnValue([]),
    };
    const received = vi.fn<(codeLines: readonly CodeLine[]) => void>();
    const first = createCodeLinesPiece({
      modulePath: "first.ts",
      binding: { ...FIRST_CLAUSE, edition: firstEdition.value },
      hit: FIRST_HIT,
      received,
    });
    const second = createCodeLinesPiece({
      modulePath: "second.ts",
      binding: { ...SECOND_CLAUSE, edition: firstEdition.value },
      hit: SECOND_HIT,
      received,
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first, second],
      parse,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [
          { ...FIRST_HIT, file: FILE },
          { ...SECOND_HIT, file: FILE },
        ],
        nativeExceptions: [],
        applicable: [FIRST_CLAUSE.address, SECOND_CLAUSE.address],
        inapplicable: [],
      },
    });
    expect(received.mock.calls).toEqual([
      [[{ source, code: 'const a = " ";' }]],
      [[{ source, code: 'const a = " ";' }]],
    ]);
    const [firstCall, secondCall] = received.mock.calls;
    assert.isDefined(firstCall);
    assert.isDefined(secondCall);
    expect(secondCall[0]).toBe(firstCall[0]);
    expect(parse.children).not.toHaveBeenCalled();
  });

  it("attributes a throwing code-lines piece as piece-invalid", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: () => ({
        outcome: "ok",
        value: { kind: "code-lines", finish: () => assert.fail("code lines failed") },
      }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: FIRST_CLAUSE.pieceRoot,
        detail: "code lines failed",
      },
    });
  });

  it("attributes a parser failure to the affected file when only a code-lines piece applies", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const finish = vi.fn().mockReturnValue([]);
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: () => ({ outcome: "ok", value: { kind: "code-lines", finish } }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    const parse: TypeScriptParsePort = {
      ...parseFixture(),
      parse: () => assert.fail("parser failed"),
    };

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: { kind: "file-unparseable", file: FILE, detail: "parser failed" },
    });
    expect(finish).not.toHaveBeenCalled();
  });

  it.each([
    { kind: "complete", completion: { kind: "complete", hits: [FIRST_HIT] } },
    { kind: "skipped", completion: { kind: "skipped" } },
  ])(
    "refuses an ignored requested read failure even when a piece returns successful $kind",
    ({ completion }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "file-unreadable", file: filePath.value, detail: "EACCES" },
      });
      const first = preparedPiece({
        modulePath: "first.ts",
        bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
        prepareFile: ({ readText: read }) => {
          read();
          return { outcome: "ok", value: completion };
        },
      });
      const parse = parseFixture();

      const observed = observeWalkerFile({
        file: { file: filePath.value, readText },
        pieces: [first],
        parse,
        escapes: [],
      });

      expect(observed).toEqual({
        outcome: "failed",
        error: { kind: "file-unreadable", file: FILE, detail: "EACCES" },
      });
      expect(readText).toHaveBeenCalledTimes(1);
      expect(parse.parse).not.toHaveBeenCalled();
    },
  );

  it("refuses a piece emitting another selected piece's clause", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: () => ({ outcome: "ok", value: { kind: "complete", hits: [SECOND_HIT] } }),
    });
    const second = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_CLAUSE, edition: firstEdition.value }],
      prepareFile: () => ({ outcome: "ok", value: { kind: "complete", hits: [] } }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first, second],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: FIRST_CLAUSE.pieceRoot,
        detail: expect.any(String),
      },
    });
  });

  it("keeps JSDoc-only descendants outside semantic callbacks and supplies one-based anchors across CRLF", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fixture = documentedSourceFixture();
    const enter = vi.fn<NonNullable<SourceObservers["enter"]>>();
    const recordAnchor = vi.fn<(anchor: Anchor) => void>();
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_CLAUSE, edition: firstEdition.value }],
      prepareFile: () => ({
        outcome: "ok",
        value: {
          kind: "syntax",
          begin: ({
            anchorAt,
          }: {
            readonly anchorAt: (request: { readonly position: number }) => Anchor;
          }) => {
            recordAnchor(anchorAt({ position: 40 }));
            return {
              enter,
              finish: () => [],
            };
          },
        },
      }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: fixture.source });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse: fixture.parse,
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        applicable: [FIRST_CLAUSE.address],
        inapplicable: [],
      },
    });
    expect(recordAnchor.mock.calls).toEqual([[{ line: 2, column: 6 }]]);
    expect(enter.mock.calls).toEqual([
      [{ node: fixture.tree }],
      [{ node: fixture.statement }],
      [{ node: fixture.declarations }],
      [{ node: fixture.declaration }],
      [{ node: fixture.identifier }],
      [{ node: fixture.objectLiteral }],
      [{ node: fixture.tree.endOfFileToken }],
    ]);
  });
});

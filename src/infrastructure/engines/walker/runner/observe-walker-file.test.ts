import { assert, describe, expect, it, vi } from "vitest";

import type { Anchor } from "../../../../domain/finding/anchor.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../domain/rule-set/create-rule-set-name.ts";
import type { Edition } from "../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import { FIRST_EDITION } from "../../../content-files/edition.ts";
import { observeWalkerFile } from "./observe-walker-file.ts";
import type { CodeLine } from "./pieces/code-text.ts";
import type { PieceHit, SourceObservers, WalkerFile } from "./pieces/walker-piece.ts";
import type {
  LoadedPreparedWalkerCheck,
  LoadedWholeRunCheck,
  PreparedWalkerPiece,
} from "./prepare-walker-pieces.ts";
import {
  defaultTypeScriptModules,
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

const TYPED_SOURCE = "/** @type {{ flag: boolean }} */\r\nconst value = {};\r\n";
const TYPED_TREE = SYNTAX_API.createSourceFile(
  FILE,
  TYPED_SOURCE,
  SYNTAX_API.ScriptTarget.Latest,
  true,
);

const FIRST_BINDING = {
  address: "example#first-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
  settingValues: {},
  settings: { module: "first.ts" },
} satisfies Omit<CheckBinding, "edition">;
const SECOND_BINDING = {
  address: "example#second-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
  settingValues: {},
  settings: { module: "second.ts" },
} satisfies Omit<CheckBinding, "edition">;
const THIRD_BINDING = {
  address: "example#third-check",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/infrastructure/engines/walker/loop-keyword/loop-statement",
  settingValues: {},
  settings: { module: "third.ts" },
} satisfies Omit<CheckBinding, "edition">;
const FIRST_HIT: PieceHit = {
  check: FIRST_BINDING.address,
  anchor: { line: 1, column: 2 },
  snippet: "first",
};
const SECOND_HIT: PieceHit = {
  check: SECOND_BINDING.address,
  anchor: { line: 1, column: 4 },
  snippet: "second",
};
const THIRD_HIT: PieceHit = {
  check: THIRD_BINDING.address,
  anchor: { line: 1, column: 15 },
  snippet: "third",
};

const HITLESS_OBSERVATION = {
  outcome: "ok",
  value: {
    hits: [],
    nativeExceptions: [],
    applicable: [FIRST_BINDING.address],
    inapplicable: [],
  },
};

const preparedPiece = (request: {
  readonly modulePath: string;
  readonly bindings: readonly CheckBinding[];
  readonly createFileCheck: LoadedPreparedWalkerCheck["createFileCheck"];
}): PreparedWalkerPiece & { readonly check: LoadedWholeRunCheck } => ({
  modulePath: request.modulePath,
  bindings: request.bindings,
  check: {
    createFileCheck: request.createFileCheck,
    readHits: vi.fn().mockReturnValue({ outcome: "ok", value: [] }),
  },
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
    readNode: ({ node }) => {
      observe({ piece: request.label, phase: "readNode", node });
    },
    readNodeEnd: ({ node }) => {
      observe({ piece: request.label, phase: "readNodeEnd", node });
    },
    readComment: ({ range }) => {
      observe({ piece: request.label, phase: "readComment", range });
    },
    readHits: () => {
      observe({ piece: request.label, phase: "readHits" });
      return request.hits;
    },
  });
  return { observe, createObservers };
};

const createSharedSourcePieces = (request: { readonly edition: Edition }) => {
  const { observe, createObservers } = createObservationStream();
  const recordAnchor = vi.fn<(anchor: Anchor) => void>();
  const recordSource = vi.fn<(request: { readonly sourceFile: SyntaxTree }) => void>();
  const first = preparedPiece({
    modulePath: "first.ts",
    bindings: [{ ...FIRST_BINDING, edition: request.edition }],
    createFileCheck: () => ({
      outcome: "ok",
      value: {
        kind: "syntax",
        createObservers: ({
          sourceFile,
          createAnchor,
        }: {
          readonly sourceFile: SyntaxTree;
          readonly createAnchor: (request: { readonly position: number }) => Anchor;
        }) => {
          recordSource({ sourceFile });
          recordAnchor(createAnchor({ position: 15 }));
          return createObservers({ label: "first", hits: [FIRST_HIT] });
        },
      },
    }),
  });
  const complete = preparedPiece({
    modulePath: "second.ts",
    bindings: [{ ...SECOND_BINDING, edition: request.edition }],
    createFileCheck: vi
      .fn()
      .mockReturnValue({ outcome: "ok", value: { kind: "complete", hits: [SECOND_HIT] } }),
  });
  const third = preparedPiece({
    modulePath: "third.ts",
    bindings: [{ ...THIRD_BINDING, edition: request.edition }],
    createFileCheck: () => ({
      outcome: "ok",
      value: {
        kind: "syntax",
        createObservers: () => createObservers({ label: "third", hits: [THIRD_HIT] }),
      },
    }),
  });
  return { observe, recordAnchor, recordSource, first, complete, third };
};

it("loads TypeScript 6 from the development install", async () => {
  const loaded = await loadParsePort({
    peers: defaultTypeScriptPeers({
      installRoot: `${import.meta.dirname}/../../../../..`,
      installForm: "source",
    }),
  });

  assert(loaded.outcome === "ok");
  const { version } = loaded.value.syntaxApi;

  expect(version).toMatch(/^6\./);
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
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: vi.fn().mockReturnValue({
        outcome: "ok",
        value: {
          kind: "complete",
          hits: [{ ...FIRST_HIT, remedy: undefined, specifics: undefined }],
        },
      }),
    });
    const skipped = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_BINDING, edition: firstEdition.value }],
      createFileCheck: vi.fn().mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
    });
    const parse = parseFixture();

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first, skipped],
      parse,
      escapes: [],
    });

    expect(observed).toStrictEqual({
      outcome: "ok",
      value: {
        hits: [{ ...FIRST_HIT, file: FILE }],
        nativeExceptions: [],
        applicable: [FIRST_BINDING.address],
        inapplicable: [SECOND_BINDING.address],
      },
    });
    expect(readText).not.toHaveBeenCalled();
    expect(parse.parse).not.toHaveBeenCalled();
    expect(parse.children).not.toHaveBeenCalled();
  });

  it("reads a team rule set piece that skips the file as inapplicable, as it does Hone's own", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>();
    const teamPiece = preparedPiece({
      modulePath: "team.ts",
      bindings: [
        {
          ...SECOND_BINDING,
          address: "team-cast#cast-site",
          ruleSet: { name: acme.value },
          edition: firstEdition.value,
        },
      ],
      createFileCheck: vi.fn().mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
    });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [teamPiece],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "ok",
      value: {
        hits: [],
        nativeExceptions: [],
        applicable: [],
        inapplicable: ["team-cast#cast-site"],
      },
    });
  });

  it("reports a file check's failure in its piece's words without reading or creating syntax observers", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    const createObservers = vi.fn().mockReturnValue({ readHits: () => [] });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: vi.fn().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: FIRST_BINDING.pieceRoot,
          detail: "the banned list is empty",
        },
      }),
    });
    const second = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_BINDING, edition: firstEdition.value }],
      createFileCheck: vi
        .fn()
        .mockReturnValue({ outcome: "ok", value: { kind: "syntax", createObservers } }),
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
      error: {
        kind: "piece-invalid",
        pieceRoot: FIRST_BINDING.pieceRoot,
        detail: { kind: "piece-text", text: "the banned list is empty" },
      },
    });
    expect(readText).not.toHaveBeenCalled();
    expect(parse.parse).not.toHaveBeenCalled();
    expect(createObservers).not.toHaveBeenCalled();
  });

  it("reuses text across complete pieces, excludes skipped bindings and emits every complete hit without parsing", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondBinding: CheckBinding = { ...SECOND_BINDING, edition: firstEdition.value };
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "ok",
      value: SOURCE,
    });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }, secondBinding],
      createFileCheck: ({ readText: read }) => {
        read();
        read();
        return { outcome: "ok", value: { kind: "complete", hits: [FIRST_HIT, SECOND_HIT] } };
      },
    });
    const skipped = preparedPiece({
      modulePath: "skipped.ts",
      bindings: [secondBinding],
      createFileCheck: vi.fn().mockReturnValue({ outcome: "ok", value: { kind: "skipped" } }),
    });
    const third = preparedPiece({
      modulePath: "third.ts",
      bindings: [{ ...THIRD_BINDING, edition: firstEdition.value }],
      createFileCheck: ({ readText: read }) => {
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
        applicable: [FIRST_BINDING.address, SECOND_BINDING.address, THIRD_BINDING.address],
        inapplicable: [SECOND_BINDING.address],
      },
    });
    expect(readText).toHaveBeenCalledTimes(1);
    expect(parse.parse).not.toHaveBeenCalled();
    expect(parse.children).not.toHaveBeenCalled();
    expect(skipped.check.createFileCheck).toHaveBeenCalledTimes(1);
    expect(first.check.readHits).not.toHaveBeenCalled();
    expect(third.check.readHits).not.toHaveBeenCalled();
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
        applicable: [FIRST_BINDING.address, SECOND_BINDING.address, THIRD_BINDING.address],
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
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: SOURCE });
    const { observe, first, complete, third } = createSharedSourcePieces({
      edition: FIRST_EDITION,
    });
    const parse = parseFixture();
    const range = {
      kind: SYNTAX_API.SyntaxKind.MultiLineCommentTrivia,
      pos: 4,
      end: 14,
      hasTrailingNewLine: false,
    };

    observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first, complete, third],
      parse,
      escapes: [],
    });

    expect(observe.mock.calls).toEqual([
      [{ piece: "first", phase: "readNode", node: TREE }],
      [{ piece: "third", phase: "readNode", node: TREE }],
      [{ piece: "first", phase: "readNode", node: OUTER_BLOCK }],
      [{ piece: "third", phase: "readNode", node: OUTER_BLOCK }],
      [{ piece: "first", phase: "readNode", node: INNER_BLOCK }],
      [{ piece: "third", phase: "readNode", node: INNER_BLOCK }],
      [{ piece: "first", phase: "readComment", range }],
      [{ piece: "third", phase: "readComment", range }],
      [{ piece: "first", phase: "readNodeEnd", node: INNER_BLOCK }],
      [{ piece: "third", phase: "readNodeEnd", node: INNER_BLOCK }],
      [{ piece: "first", phase: "readNodeEnd", node: OUTER_BLOCK }],
      [{ piece: "third", phase: "readNodeEnd", node: OUTER_BLOCK }],
      [{ piece: "first", phase: "readNode", node: TREE.endOfFileToken }],
      [{ piece: "third", phase: "readNode", node: TREE.endOfFileToken }],
      [{ piece: "first", phase: "readNodeEnd", node: TREE.endOfFileToken }],
      [{ piece: "third", phase: "readNodeEnd", node: TREE.endOfFileToken }],
      [{ piece: "first", phase: "readNodeEnd", node: TREE }],
      [{ piece: "third", phase: "readNodeEnd", node: TREE }],
      [{ piece: "first", phase: "readHits" }],
      [{ piece: "third", phase: "readHits" }],
    ]);
    expect(first.check.readHits).not.toHaveBeenCalled();
    expect(third.check.readHits).not.toHaveBeenCalled();
  });

  it("caches a failed text read and returns its affected-input failure before parsing or creating syntax observers", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readText = vi.fn<WalkerFile["readText"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "file-unreadable", file: filePath.value, detail: "EACCES" },
    });
    const createObservers = vi.fn().mockReturnValue({ readHits: () => [] });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: ({ readText: read }) => {
        read();
        read();
        return { outcome: "ok", value: { kind: "syntax", createObservers } };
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
    expect(createObservers).not.toHaveBeenCalled();
    expect(first.check.readHits).not.toHaveBeenCalled();
  });

  it.each([
    {
      boundary: "createFileCheck",
      createFileCheck: () => ({ outcome: "ok", value: { kind: "unknown" } }),
      contract: "file-check",
      refused: {
        kind: "field-refused",
        path: ["value", "kind"],
        refusal: {
          kind: "value-not-allowed",
          allowed: ["skipped", "complete", "syntax", "code-lines", "typed"],
        },
      },
    },
    {
      boundary: "createObservers",
      createFileCheck: () => ({
        outcome: "ok",
        value: { kind: "syntax", createObservers: () => ({ readHits: "readHits" }) },
      }),
      contract: "observers",
      refused: {
        kind: "field-refused",
        path: ["readHits"],
        refusal: { kind: "wrong-type", type: "function" },
      },
    },
    {
      boundary: "source readHits",
      createFileCheck: () => ({
        outcome: "ok",
        value: { kind: "syntax", createObservers: () => ({ readHits: () => ({ hits: [] }) }) },
      }),
      contract: "hits",
      refused: {
        kind: "field-refused",
        path: [],
        refusal: { kind: "wrong-type", type: "array" },
      },
    },
  ])(
    "refuses malformed actual output from $boundary as piece-invalid",
    ({ createFileCheck, contract, refused }) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const first = preparedPiece({
        modulePath: "first.ts",
        bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
        createFileCheck,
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
          pieceRoot: FIRST_BINDING.pieceRoot,
          detail: { kind: "walker-answer-refused", contract, fields: [refused] },
        },
      });
    },
  );

  it.each(["readNode", "readNodeEnd", "readComment", "readHits"])(
    "refuses a non-function %s observer as piece-invalid naming the observer",
    (observer) => {
      const filePath = createRepoPath(FILE);
      assert(filePath.outcome === "ok");
      const firstEdition = createEdition("1");
      assert(firstEdition.outcome === "ok");
      const first = preparedPiece({
        modulePath: "first.ts",
        bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
        createFileCheck: () => ({
          outcome: "ok",
          value: { kind: "syntax", createObservers: () => ({ readHits: () => [], [observer]: 7 }) },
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
          pieceRoot: FIRST_BINDING.pieceRoot,
          detail: {
            kind: "walker-answer-refused",
            contract: "observers",
            fields: [
              {
                kind: "field-refused",
                path: [observer],
                refusal: { kind: "wrong-type", type: "function" },
              },
            ],
          },
        },
      });
    },
  );

  it("hands each observer the node the walk is visiting and publishes what readHits returns", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const entered = vi.fn();
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: {
          kind: "syntax",
          createObservers: () => ({ readNode: entered, readHits: () => [FIRST_HIT] }),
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

    expect(entered).toHaveBeenCalledWith({ node: TREE });
    expect(observed.outcome).toBe("ok");
  });

  it("attributes a thrown observer to its piece and does not publish source completion", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const readHits = vi.fn().mockReturnValue([FIRST_HIT]);
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: {
          kind: "syntax",
          createObservers: () => ({
            readNode: () => assert.fail("observer failed"),
            readHits,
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
        pieceRoot: FIRST_BINDING.pieceRoot,
        detail: { kind: "piece-text", text: "observer failed" },
      },
    });
    expect(readHits).not.toHaveBeenCalled();
  });

  it("attributes a throw while creating the observers to its piece", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: { kind: "syntax", createObservers: () => assert.fail("no observers") },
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
        pieceRoot: FIRST_BINDING.pieceRoot,
        detail: { kind: "piece-text", text: "no observers" },
      },
    });
  });

  it("names the version 2 observer members a piece still returns, with their version 3 names", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: { kind: "syntax", createObservers: () => ({ enter: () => {}, finish: () => [] }) },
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
        kind: "pieces-on-old-names",
        pieces: [
          {
            pieceRoot: FIRST_BINDING.pieceRoot,
            renamed: [
              { old: "enter", current: "readNode" },
              { old: "finish", current: "readHits" },
            ],
          },
        ],
      },
    });
  });

  it("names a version 2 observer member a piece returns beside its version 3 members", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: {
          kind: "syntax",
          createObservers: () => ({ enter: () => {}, readNode: () => {}, readHits: () => [] }),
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
        kind: "pieces-on-old-names",
        pieces: [
          { pieceRoot: FIRST_BINDING.pieceRoot, renamed: [{ old: "enter", current: "readNode" }] },
        ],
      },
    });
  });

  it("names a version 2 file check member a piece returns beside its version 3 member", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: {
          kind: "syntax",
          begin: () => ({}),
          createObservers: () => ({ readHits: () => [] }),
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
        kind: "pieces-on-old-names",
        pieces: [
          {
            pieceRoot: FIRST_BINDING.pieceRoot,
            renamed: [{ old: "begin", current: "createObservers" }],
          },
        ],
      },
    });
  });

  it("names the version 2 member of a code-lines file check a piece still returns", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({ outcome: "ok", value: { kind: "code-lines", finish: () => [] } }),
    });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText: vi.fn<WalkerFile["readText"]>() },
      pieces: [first],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          {
            pieceRoot: FIRST_BINDING.pieceRoot,
            renamed: [{ old: "finish", current: "mapCodeLinesToHits" }],
          },
        ],
      },
    });
  });

  it("names every piece on version 2 file check names in one failure", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, pieceRoot: "/team/first", edition: firstEdition.value }],
      createFileCheck: () => ({ outcome: "ok", value: { kind: "code-lines", finish: () => [] } }),
    });
    const second = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_BINDING, pieceRoot: "/team/second", edition: firstEdition.value }],
      createFileCheck: () => ({ outcome: "ok", value: { kind: "syntax", begin: () => ({}) } }),
    });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText: vi.fn<WalkerFile["readText"]>() },
      pieces: [first, second],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          { pieceRoot: "/team/first", renamed: [{ old: "finish", current: "mapCodeLinesToHits" }] },
          { pieceRoot: "/team/second", renamed: [{ old: "begin", current: "createObservers" }] },
        ],
      },
    });
  });

  it("names a piece on version 2 file check names and another on version 2 observer names in one failure", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, pieceRoot: "/team/first", edition: firstEdition.value }],
      createFileCheck: () => ({ outcome: "ok", value: { kind: "code-lines", finish: () => [] } }),
    });
    const second = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_BINDING, pieceRoot: "/team/second", edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: { kind: "syntax", createObservers: () => ({ leave: () => {}, finish: () => [] }) },
      }),
    });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText: () => ({ outcome: "ok", value: SOURCE }) },
      pieces: [first, second],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          { pieceRoot: "/team/first", renamed: [{ old: "finish", current: "mapCodeLinesToHits" }] },
          {
            pieceRoot: "/team/second",
            renamed: [
              { old: "leave", current: "readNodeEnd" },
              { old: "finish", current: "readHits" },
            ],
          },
        ],
      },
    });
  });

  it("names two pieces on version 2 observer names in one failure", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, pieceRoot: "/team/first", edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: { kind: "syntax", createObservers: () => ({ enter: () => {}, finish: () => [] }) },
      }),
    });
    const second = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_BINDING, pieceRoot: "/team/second", edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: {
          kind: "syntax",
          createObservers: () => ({ comment: () => {}, finish: () => [] }),
        },
      }),
    });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText: () => ({ outcome: "ok", value: SOURCE }) },
      pieces: [first, second],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "pieces-on-old-names",
        pieces: [
          {
            pieceRoot: "/team/first",
            renamed: [
              { old: "enter", current: "readNode" },
              { old: "finish", current: "readHits" },
            ],
          },
          {
            pieceRoot: "/team/second",
            renamed: [
              { old: "comment", current: "readComment" },
              { old: "finish", current: "readHits" },
            ],
          },
        ],
      },
    });
  });

  it("attributes a parser failure to the affected file before creating any source observer", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const createObservers = vi.fn().mockReturnValue({ readHits: () => [] });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({ outcome: "ok", value: { kind: "syntax", createObservers } }),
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
    expect(createObservers).not.toHaveBeenCalled();
  });

  it("gives every code-lines piece the same code lines of the parsed file and publishes their hits", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const source = 'const a = "b";';
    const tree = SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true);
    const parse: TypeScriptParsePort = {
      syntaxApi: SYNTAX_API,
      parse: vi.fn<TypeScriptParsePort["parse"]>().mockReturnValue(tree),
      children: vi.fn<TypeScriptParsePort["children"]>().mockReturnValue([]),
    };
    const mapCodeLinesToHits = vi
      .fn<(request: { readonly codeLines: readonly CodeLine[] }) => readonly PieceHit[]>()
      .mockReturnValueOnce([FIRST_HIT])
      .mockReturnValueOnce([SECOND_HIT]);
    const createFileCheck = () =>
      ({ outcome: "ok", value: { kind: "code-lines", mapCodeLinesToHits } }) as const;
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: FIRST_EDITION }],
      createFileCheck,
    });
    const second = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_BINDING, edition: FIRST_EDITION }],
      createFileCheck,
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
        applicable: [FIRST_BINDING.address, SECOND_BINDING.address],
        inapplicable: [],
      },
    });
    expect(mapCodeLinesToHits.mock.calls).toEqual([
      [{ codeLines: [{ source, code: 'const a = " ";' }] }],
      [{ codeLines: [{ source, code: 'const a = " ";' }] }],
    ]);
    const [firstCall, secondCall] = mapCodeLinesToHits.mock.calls;
    assert.isDefined(firstCall);
    assert.isDefined(secondCall);
    expect(secondCall[0].codeLines).toBe(firstCall[0].codeLines);
    expect(parse.children).not.toHaveBeenCalled();
  });

  it("builds no code lines when no code-lines piece applies to the parsed file", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const source = 'const a = "b";';
    const tree = SYNTAX_API.createSourceFile(FILE, source, SYNTAX_API.ScriptTarget.Latest, true);
    const readTokenStart = vi.spyOn(tree.endOfFileToken, "getStart");
    const parse: TypeScriptParsePort = {
      syntaxApi: SYNTAX_API,
      parse: vi.fn<TypeScriptParsePort["parse"]>().mockReturnValue(tree),
      children: vi.fn<TypeScriptParsePort["children"]>().mockReturnValue([]),
    };
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: {
          kind: "syntax",
          createObservers: () => ({
            readNode: () => undefined,
            readNodeEnd: () => undefined,
            readComment: () => undefined,
            readHits: () => [FIRST_HIT],
          }),
        },
      }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: source });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse,
      escapes: [],
    });

    expect(observed).toStrictEqual({
      outcome: "ok",
      value: {
        hits: [{ ...FIRST_HIT, file: FILE }],
        nativeExceptions: [],
        applicable: [FIRST_BINDING.address],
        inapplicable: [],
      },
    });
    expect(readTokenStart).not.toHaveBeenCalled();
  });

  it("attributes a throwing code-lines piece as piece-invalid", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: { kind: "code-lines", mapCodeLinesToHits: () => assert.fail("code lines failed") },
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
        pieceRoot: FIRST_BINDING.pieceRoot,
        detail: { kind: "piece-text", text: "code lines failed" },
      },
    });
  });

  it("attributes a parser failure to the affected file when only a code-lines piece applies", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const mapCodeLinesToHits = vi
      .fn<(request: { readonly codeLines: readonly CodeLine[] }) => readonly PieceHit[]>()
      .mockReturnValue([]);
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({ outcome: "ok", value: { kind: "code-lines", mapCodeLinesToHits } }),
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
    expect(mapCodeLinesToHits).not.toHaveBeenCalled();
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
        bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
        createFileCheck: ({ readText: read }) => {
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

  it("refuses a piece emitting another selected piece's check", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({ outcome: "ok", value: { kind: "complete", hits: [SECOND_HIT] } }),
    });
    const second = preparedPiece({
      modulePath: "second.ts",
      bindings: [{ ...SECOND_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({ outcome: "ok", value: { kind: "complete", hits: [] } }),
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
        pieceRoot: FIRST_BINDING.pieceRoot,
        detail: { kind: "hit-outside-bindings", check: "example#second-check" },
      },
    });
  });

  it("refuses a piece that answers typed without saying in its settings that it reads types", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const piece = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: firstEdition.value }],
      createFileCheck: () => ({
        outcome: "ok",
        value: { kind: "typed", mapTypesToHits: () => [FIRST_HIT] },
      }),
    });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText: () => ({ outcome: "ok", value: SOURCE }) },
      pieces: [piece],
      parse: parseFixture(),
      escapes: [],
    });

    expect(observed).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: FIRST_BINDING.pieceRoot,
        detail: { kind: "typed-answer-without-types" },
      },
    });
  });

  it("keeps JSDoc-only descendants outside semantic callbacks", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const statement = TYPED_TREE.getChildAt(0, TYPED_TREE).getChildAt(0, TYPED_TREE);
    const declarations = statement.getChildAt(1, TYPED_TREE);
    const declaration = declarations.getChildAt(1, TYPED_TREE).getChildAt(0, TYPED_TREE);
    const identifier = declaration.getChildAt(0, TYPED_TREE);
    const objectLiteral = declaration.getChildAt(2, TYPED_TREE);
    const children = vi
      .fn<TypeScriptParsePort["children"]>()
      .mockReturnValueOnce([statement, TYPED_TREE.endOfFileToken])
      .mockReturnValueOnce([declarations])
      .mockReturnValueOnce([declaration])
      .mockReturnValueOnce([identifier, objectLiteral])
      .mockReturnValue([]);
    const readNode = vi.fn<NonNullable<SourceObservers["readNode"]>>();
    const createObservers = () => ({ readNode, readHits: () => [] });
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: FIRST_EDITION }],
      createFileCheck: () => ({ outcome: "ok", value: { kind: "syntax", createObservers } }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: TYPED_SOURCE });

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse: { syntaxApi: SYNTAX_API, parse: vi.fn().mockReturnValue(TYPED_TREE), children },
      escapes: [],
    });

    expect(observed).toEqual(HITLESS_OBSERVATION);
    expect(readNode.mock.calls).toEqual([
      [{ node: TYPED_TREE }],
      [{ node: statement }],
      [{ node: declarations }],
      [{ node: declaration }],
      [{ node: identifier }],
      [{ node: objectLiteral }],
      [{ node: TYPED_TREE.endOfFileToken }],
    ]);
  });

  it("supplies one-based anchors across CRLF", () => {
    const filePath = createRepoPath(FILE);
    assert(filePath.outcome === "ok");
    const recordAnchor = vi.fn<(anchor: Anchor) => void>();
    const first = preparedPiece({
      modulePath: "first.ts",
      bindings: [{ ...FIRST_BINDING, edition: FIRST_EDITION }],
      createFileCheck: () => ({
        outcome: "ok",
        value: {
          kind: "syntax",
          createObservers: ({
            createAnchor,
          }: {
            readonly createAnchor: (request: { readonly position: number }) => Anchor;
          }) => {
            recordAnchor(createAnchor({ position: 40 }));
            return { readHits: () => [] };
          },
        },
      }),
    });
    const readText = vi
      .fn<WalkerFile["readText"]>()
      .mockReturnValue({ outcome: "ok", value: TYPED_SOURCE });
    const children = vi.fn<TypeScriptParsePort["children"]>().mockReturnValue([]);

    const observed = observeWalkerFile({
      file: { file: filePath.value, readText },
      pieces: [first],
      parse: { syntaxApi: SYNTAX_API, parse: vi.fn().mockReturnValue(TYPED_TREE), children },
      escapes: [],
    });

    expect(observed).toEqual(HITLESS_OBSERVATION);
    expect(recordAnchor.mock.calls).toEqual([[{ line: 2, column: 6 }]]);
  });
});

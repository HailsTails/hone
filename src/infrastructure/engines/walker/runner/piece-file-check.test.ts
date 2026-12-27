import { assert, describe, expect, it } from "vitest";

import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import { FIRST_EDITION } from "../../../content-files/edition.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { createPieceFileCheck, createTreeAnchor, runPieceForHits } from "./piece-file-check.ts";
import type { PieceHit } from "./pieces/walker-piece.ts";
import type { PreparedWalkerPiece } from "./prepare-walker-pieces.ts";
import { defaultTypeScriptModules } from "./toolchain/typescript-parse.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const PIECE_ROOT = "/install/piece";

const BINDING: CheckBinding = {
  address: "example#first",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: PIECE_ROOT,
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "check.ts" },
};

const HIT: PieceHit = {
  check: "example#first",
  anchor: { line: 1, column: 0 },
  snippet: "save()",
};

const PIECE: PreparedWalkerPiece = {
  modulePath: "/install/piece/check.ts",
  bindings: [BINDING],
  check: {
    createFileCheck: () => ({ outcome: "ok", value: { kind: "skipped" } }),
    readHits: () => ({ outcome: "ok", value: [] }),
  },
};

describe("createPieceFileCheck", () => {
  it.each([{ kind: "skipped" }, { kind: "complete", hits: [HIT] }])(
    "gives the piece beside its $kind answer",
    (answer) => {
      const piece: PreparedWalkerPiece = {
        ...PIECE,
        check: {
          ...PIECE.check,
          createFileCheck: () => ({ outcome: "ok", value: answer }),
        },
      };

      const checked = createPieceFileCheck({
        file: {
          file: repoPathSchema.parse("src/a.ts"),
          readText: () => ({ outcome: "ok", value: "" }),
        },
        piece,
      });

      expect(checked).toEqual({ outcome: "ok", value: { piece, check: answer } });
    },
  );

  it("refuses an answer of a kind the runner doesn't know", () => {
    const checked = createPieceFileCheck({
      file: {
        file: repoPathSchema.parse("src/a.ts"),
        readText: () => ({ outcome: "ok", value: "" }),
      },
      piece: {
        ...PIECE,
        check: {
          ...PIECE.check,
          createFileCheck: () => ({ outcome: "ok", value: { kind: "guessed" } }),
        },
      },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: {
          kind: "walker-answer-refused",
          contract: "file-check",
          fields: [
            {
              kind: "field-refused",
              path: ["value", "kind"],
              refusal: {
                kind: "value-not-allowed",
                allowed: ["skipped", "complete", "syntax", "code-lines", "typed"],
              },
            },
          ],
        },
      },
    });
  });

  it("is piece-invalid, with what the piece threw, when creating the file check throws", () => {
    const checked = createPieceFileCheck({
      file: {
        file: repoPathSchema.parse("src/a.ts"),
        readText: () => ({ outcome: "ok", value: "" }),
      },
      piece: {
        ...PIECE,
        check: { ...PIECE.check, createFileCheck: () => assert.fail("no file check") },
      },
    });

    expect(checked).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: { kind: "piece-text", text: "no file check" },
      },
    });
  });
});

describe("createTreeAnchor", () => {
  it.each([
    { position: 7, anchor: { line: 2, column: 2 } },
    { position: -1, anchor: { line: 1, column: 0 } },
    { position: 99, anchor: { line: 2, column: 4 } },
  ])("places $position at $anchor, inside the text", ({ position, anchor }) => {
    const tree = SYNTAX_API.createSourceFile(
      "a.ts",
      "one;\ntwo;",
      SYNTAX_API.ScriptTarget.Latest,
      true,
    );

    const placed = createTreeAnchor({ tree, position });

    expect(placed).toEqual(anchor);
  });
});

describe("runPieceForHits", () => {
  it("gives the hits the piece returns for its own checks", () => {
    const hits = runPieceForHits({ piece: PIECE, run: () => [HIT] });

    expect(hits).toEqual({ outcome: "ok", value: [HIT] });
  });

  it("is piece-invalid, with what the piece threw, when it throws", () => {
    const hits = runPieceForHits({ piece: PIECE, run: () => assert.fail("broken") });

    expect(hits).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: { kind: "piece-text", text: "broken" },
      },
    });
  });

  it("is piece-invalid, naming the refused answer, when the piece returns no list", () => {
    const hits = runPieceForHits({ piece: PIECE, run: () => "save()" });

    expect(hits).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: {
          kind: "walker-answer-refused",
          contract: "hits",
          fields: [
            { kind: "field-refused", path: [], refusal: { kind: "wrong-type", type: "array" } },
          ],
        },
      },
    });
  });

  it("is piece-invalid, naming the check, when the piece answers a hit for another check", () => {
    const hits = runPieceForHits({
      piece: PIECE,
      run: () => [{ ...HIT, check: "example#second" }],
    });

    expect(hits).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: PIECE_ROOT,
        detail: { kind: "hit-outside-bindings", check: "example#second" },
      },
    });
  });
});

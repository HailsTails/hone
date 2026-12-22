import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../src/domain/rule-set/create-edition.ts";
import type { CheckBinding, LintCheckBinding } from "../../../src/domain/runner/check-binding.ts";
import type { ListedPiece } from "./listed-piece.ts";
import { findPiecesNotRun } from "./pieces-not-run.ts";

const LET_BINDING = {
  address: "rebinding#test-body",
  ruleSet: "hone",
  engine: "walker",
  settings: {},
  pieceRoot: "/repo/rebinding/test-body",
  anchor: { kind: "file" },
  checkSettings: {},
} satisfies Omit<CheckBinding, "edition">;

const ANY_BINDING = {
  ...LET_BINDING,
  address: "untyped-value#explicit-any",
  ruleSet: "hone",
  engine: "eslint",
  checkOptions: { kind: "piece" },
} satisfies Omit<LintCheckBinding, "edition">;

describe("findPiecesNotRun", () => {
  it("refuses nothing where each listed piece runs at each edition", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const pieces: readonly ListedPiece[] = [
      {
        engine: "walker",
        check: "rebinding#test-body",
        editions: [firstEdition.value, secondEdition.value],
      },
      { engine: "eslint", check: "untyped-value#explicit-any", editions: [firstEdition.value] },
    ];
    const bindings: readonly CheckBinding[] = [
      { ...LET_BINDING, edition: firstEdition.value },
      { ...LET_BINDING, edition: secondEdition.value },
      { ...ANY_BINDING, edition: firstEdition.value },
    ];

    const found = findPiecesNotRun({ pieces, bindings });

    expect(found).toEqual([]);
  });

  it("refuses each edition of a piece with no binding", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const pieces: readonly ListedPiece[] = [
      {
        engine: "walker",
        check: "rebinding#test-body",
        editions: [firstEdition.value, secondEdition.value],
      },
      { engine: "eslint", check: "untyped-value#explicit-any", editions: [firstEdition.value] },
    ];
    const bindings: readonly CheckBinding[] = [{ ...ANY_BINDING, edition: firstEdition.value }];

    const found = findPiecesNotRun({ pieces, bindings });

    expect(found).toEqual([
      { kind: "piece-not-run", engine: "walker", check: "rebinding#test-body", edition: "1" },
      { kind: "piece-not-run", engine: "walker", check: "rebinding#test-body", edition: "2" },
    ]);
  });

  it("refuses an edition with no binding", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const pieces: readonly ListedPiece[] = [
      {
        engine: "walker",
        check: "rebinding#test-body",
        editions: [firstEdition.value, secondEdition.value],
      },
    ];
    const bindings: readonly CheckBinding[] = [{ ...LET_BINDING, edition: secondEdition.value }];

    const found = findPiecesNotRun({ pieces, bindings });

    expect(found).toEqual([
      { kind: "piece-not-run", engine: "walker", check: "rebinding#test-body", edition: "1" },
    ]);
  });

  it("refuses a piece of an engine stripped from the bindings, where another engine runs its check", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const pieces: readonly ListedPiece[] = [
      { engine: "eslint", check: "untyped-value#explicit-any", editions: [firstEdition.value] },
    ];
    const bindings: readonly CheckBinding[] = [
      { ...ANY_BINDING, engine: "walker", edition: firstEdition.value },
    ];

    const found = findPiecesNotRun({ pieces, bindings });

    expect(found).toEqual([
      {
        kind: "piece-not-run",
        engine: "eslint",
        check: "untyped-value#explicit-any",
        edition: "1",
      },
    ]);
  });

  it("refuses an empty listing", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const bindings: readonly CheckBinding[] = [{ ...LET_BINDING, edition: firstEdition.value }];

    const found = findPiecesNotRun({ pieces: [], bindings });

    expect(found).toEqual([{ kind: "no-piece-listed" }]);
  });
});

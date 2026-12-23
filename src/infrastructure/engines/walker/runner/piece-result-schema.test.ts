import { describe, expect, it } from "vitest";

import { checkCaseVerdictSchema } from "../../protocol/runner-module/runner-result-schema.ts";
import { createPieceResultSchema } from "./piece-result-schema.ts";

describe("createPieceResultSchema", () => {
  it("reads the value a piece gives by the value's own schema", () => {
    const given = {
      outcome: "ok",
      value: { check: "team-let#let", caseName: "class", flaggedLines: [4] },
    };

    const parsed = createPieceResultSchema({ value: checkCaseVerdictSchema }).safeParse(given);

    expect(parsed).toEqual({ success: true, data: given });
  });

  it("refuses a value its schema refuses", () => {
    const given = { outcome: "ok", value: { check: "team-let#let", flaggedLines: [4] } };

    const parsed = createPieceResultSchema({ value: checkCaseVerdictSchema }).safeParse(given);

    expect(parsed.success).toBe(false);
  });

  it("reads what a piece says is wrong with it as the piece's own text", () => {
    const given = {
      outcome: "failed",
      error: {
        kind: "piece-invalid",
        pieceRoot: "/team/no-let",
        detail: "the banned list is empty",
      },
    };

    const parsed = createPieceResultSchema({ value: checkCaseVerdictSchema }).safeParse(given);

    expect(parsed).toEqual({
      success: true,
      data: {
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: "/team/no-let",
          detail: { kind: "piece-text", text: "the banned list is empty" },
        },
      },
    });
  });

  it.each([
    {
      kind: "file-unreadable",
      detail: { kind: "parser-text", parser: "node", text: "EACCES" },
    },
    { kind: "file-unreadable", detail: { kind: "not-a-file", path: "/repository/a" } },
    { kind: "file-unparseable", detail: "unexpected token" },
  ])("reads a $kind failure back with its file and detail $detail", ({ kind, detail }) => {
    const given = {
      outcome: "failed",
      error: { kind, file: "src/alpha.ts", detail },
    };

    const parsed = createPieceResultSchema({ value: checkCaseVerdictSchema }).safeParse(given);

    expect(parsed).toEqual({ success: true, data: given });
  });

  it.each([
    { kind: "setting-undeclared", settingKind: "value" },
    { kind: "setting-kind-undeclared", settingKind: "pattern-list" },
    { kind: "setting-kind-unknown" },
  ])("reads a $kind failure back with its check and setting", (refused) => {
    const given = {
      outcome: "failed",
      error: { ...refused, pieceRoot: "/team/no-let", check: "team-let#let", setting: "banned" },
    };

    const parsed = createPieceResultSchema({ value: checkCaseVerdictSchema }).safeParse(given);

    expect(parsed).toEqual({ success: true, data: given });
  });

  it("refuses a failure a piece cannot give", () => {
    const given = { outcome: "failed", error: { kind: "tool-failed", detail: "boom" } };

    const parsed = createPieceResultSchema({ value: checkCaseVerdictSchema }).safeParse(given);

    expect(parsed.success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { programStopSchema, tsconfigRefusalSchema } from "./types-not-read-schema.ts";

describe("tsconfigRefusalSchema", () => {
  it.each([
    { kind: "tsconfig-unparsed" },
    { kind: "parser-text", parser: "typescript", text: "Unknown option 'strickt'." },
    { kind: "parser-text", parser: "oxlint", text: "Option baseUrl is removed" },
  ])("reads a $kind refusal back with its data", (refusal) => {
    const parsed = tsconfigRefusalSchema.safeParse(refusal);

    expect(parsed).toEqual({ success: true, data: refusal });
  });

  it("refuses words from a parser that does not read a tsconfig", () => {
    const refusal = { kind: "parser-text", parser: "eslint", text: "Parsing error" };

    const parsed = tsconfigRefusalSchema.safeParse(refusal);

    expect(parsed.success).toBe(false);
  });
});

describe("programStopSchema", () => {
  it.each([
    {
      kind: "typescript-threw",
      tsconfig: "web/tsconfig.json",
      thrown: { kind: "parser-text", parser: "typescript", text: "Debug Failure" },
    },
    {
      kind: "refused-elsewhere",
      file: "/elsewhere/tsconfig.json",
      refusal: { kind: "parser-text", parser: "oxlint", text: "Invalid tsconfig" },
    },
    { kind: "oxlint-run-failed", failure: { kind: "timed-out", stdout: "", stderr: "" } },
    { kind: "oxlint-silent-exit", status: 3 },
    {
      kind: "oxlint-said",
      said: [{ kind: "parser-text", parser: "oxlint", text: "out of memory" }],
    },
  ])("reads a $kind stop back with its data", (stop) => {
    const parsed = programStopSchema.safeParse(stop);

    expect(parsed).toEqual({ success: true, data: stop });
  });

  it.each([
    { kind: "oxlint-said", said: [] },
    {
      kind: "typescript-threw",
      tsconfig: "../tsconfig.json",
      thrown: { kind: "parser-text", parser: "typescript", text: "x" },
    },
  ])("refuses a $kind stop whose data cannot be so", (stop) => {
    const parsed = programStopSchema.safeParse(stop);

    expect(parsed.success).toBe(false);
  });
});

import { assert, describe, expect, it } from "vitest";

import { PROJECTION_WRITE_EFFECTS } from "../../../../domain/runner/runner-result-types.ts";
import { readDocumentFields } from "../../../content-files/document-fields.ts";
import {
  checkCaseVerdictSchema,
  projectionWriteSchema,
  createRunnerCallResultSchema,
  remedySchema,
  createRunnerResultSchema,
} from "./runner-result-schema.ts";

describe("remedySchema", () => {
  it("reads a remedy as the form it names, leaving out a fix sentence a piece still sends", () => {
    const remedy = { form: "a-ternary", fix: "State each value." };

    const parsed = remedySchema.safeParse(remedy);

    expect(parsed).toEqual({ success: true, data: { form: "a-ternary" } });
  });

  it.each([
    { kind: "reference-missing", reference: "./tsconfig.node.json" },
    {
      kind: "reference-ambiguous",
      reference: "TSConfig.App.json",
      matches: ["tsconfig.app.json", "TSCONFIG.APP.JSON"],
    },
    { kind: "reference-cycle", chain: ["tsconfig.json", "tsconfig.app.json", "tsconfig.json"] },
    {
      kind: "config-diagnostic",
      diagnostics: [
        {
          code: 5083,
          message: {
            kind: "parser-text",
            parser: "typescript",
            text: "Cannot read file 'missing.json'.",
          },
        },
      ],
    },
  ])("reads an unresolved reference with its $kind reason", (reason) => {
    const remedy = { unresolved: reason };

    const parsed = remedySchema.safeParse(remedy);

    expect(parsed).toEqual({ success: true, data: remedy });
  });

  it.each([
    {
      name: "an ambiguous reference with no match",
      reason: { kind: "reference-ambiguous", reference: "a.json", matches: [] },
    },
    { name: "a cycle with no config", reason: { kind: "reference-cycle", chain: [] } },
    { name: "a diagnostic with no entry", reason: { kind: "config-diagnostic", diagnostics: [] } },
    {
      name: "a diagnostic whose text another parser wrote",
      reason: {
        kind: "config-diagnostic",
        diagnostics: [{ code: 1, message: { kind: "parser-text", parser: "json", text: "bad" } }],
      },
    },
  ])("refuses $name", ({ reason }) => {
    const remedy = { unresolved: reason };

    const parsed = remedySchema.safeParse(remedy);

    expect(parsed.success).toBe(false);
  });
});

describe("remedySchema, the unresolved-reference form", () => {
  it.each([
    { name: "named as a plain form, with no reason", remedy: { form: "unresolved-reference" } },
    { name: "neither a form nor a reason", remedy: {} },
    {
      name: "a reason beside another form",
      remedy: {
        form: "a-ternary",
        unresolved: { kind: "reference-missing", reference: "./tsconfig.node.json" },
      },
    },
  ])("refuses $name, naming the form", ({ remedy }) => {
    const parsed = remedySchema.safeParse(remedy);

    assert(!parsed.success);
    expect(parsed.error.issues).toStrictEqual([
      { code: "custom", path: ["form"], message: expect.any(String) },
    ]);
  });
});

describe("checkCaseVerdictSchema", () => {
  it("accepts a case's flagged lines under the check they belong to", () => {
    const parsed = checkCaseVerdictSchema.safeParse({
      check: "authored-class-or-this#class-keyword",
      caseName: "class",
      flaggedLines: [1],
    });

    expect(parsed).toEqual({
      success: true,
      data: { check: "authored-class-or-this#class-keyword", caseName: "class", flaggedLines: [1] },
    });
  });

  it.each([
    { name: "no check", verdict: { caseName: "class", flaggedLines: [1] } },
    {
      name: "a check that is not an address",
      verdict: { check: "class-keyword", caseName: "class", flaggedLines: [] },
    },
    {
      name: "a check that is only the separator",
      verdict: { check: "#", caseName: "class", flaggedLines: [] },
    },
    {
      name: "a check with two separators",
      verdict: { check: "A B#x#y", caseName: "class", flaggedLines: [] },
    },
    {
      name: "no case name",
      verdict: { check: "authored-class-or-this#class-keyword", flaggedLines: [] },
    },
    {
      name: "flagged lines that are not numbers",
      verdict: {
        check: "authored-class-or-this#class-keyword",
        caseName: "class",
        flaggedLines: ["1"],
      },
    },
  ])("refuses a verdict with $name", ({ verdict }) => {
    const parsed = checkCaseVerdictSchema.safeParse(verdict);

    expect(parsed.success).toBe(false);
  });
});

describe("projectionWriteSchema", () => {
  it.each(PROJECTION_WRITE_EFFECTS)("accepts a %s write", (effect) => {
    const projectionWrite = { path: "eslint.config.js", effect };

    const parsed = projectionWriteSchema.safeParse(projectionWrite);

    expect(parsed).toEqual({ success: true, data: projectionWrite });
  });

  it("refuses an effect outside the projection write effects", () => {
    const parsed = projectionWriteSchema.safeParse({
      path: "eslint.config.js",
      effect: "deleted",
    });

    expect(parsed.success).toBe(false);
  });

  it("refuses a write whose path is not a repository path", () => {
    const parsed = projectionWriteSchema.safeParse({
      path: "../eslint.config.js",
      effect: "written",
    });

    expect(parsed.success).toBe(false);
  });
});

describe("createRunnerResultSchema", () => {
  it("parses an ok envelope carrying its value", () => {
    const parsed = createRunnerResultSchema({ value: projectionWriteSchema }).safeParse({
      outcome: "ok",
      value: { path: "eslint.config.js", effect: "written" },
    });

    expect(parsed).toEqual({
      success: true,
      data: { outcome: "ok", value: { path: "eslint.config.js", effect: "written" } },
    });
  });

  it("parses a failed envelope carrying a runner failure", () => {
    const parsed = createRunnerResultSchema({ value: projectionWriteSchema }).safeParse({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "unconverted", text: "eslint exited 2" } },
    });

    expect(parsed).toEqual({
      success: true,
      data: {
        outcome: "failed",
        error: { kind: "tool-failed", detail: { kind: "unconverted", text: "eslint exited 2" } },
      },
    });
  });

  it("refuses an ok envelope whose value fails the value schema", () => {
    const parsed = createRunnerResultSchema({ value: projectionWriteSchema }).safeParse({
      outcome: "ok",
      value: "no write",
    });

    expect(parsed.success).toBe(false);
  });

  it("refuses a failed envelope whose error is not a runner failure", () => {
    const parsed = createRunnerResultSchema({ value: projectionWriteSchema }).safeParse({
      outcome: "failed",
      error: { kind: "disk-full" },
    });

    expect(parsed.success).toBe(false);
  });

  it("names the field refused inside the outcome a result gives", () => {
    const schema = createRunnerResultSchema({ value: projectionWriteSchema });
    const document = { outcome: "ok", value: { path: "eslint.config.js" } };

    const read = readDocumentFields({ schema, document });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: ["value", "effect"], refusal: { kind: "missing" } }],
    });
  });
});

describe("createRunnerCallResultSchema", () => {
  it("names the field refused inside the outcome a result gives", () => {
    const schema = createRunnerCallResultSchema({ value: projectionWriteSchema });
    const document = { outcome: "ok", value: { path: "eslint.config.js" } };

    const read = readDocumentFields({ schema, document });

    expect(read).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: ["value", "effect"], refusal: { kind: "missing" } }],
    });
  });

  it("accepts a failed envelope carrying several runner failures", () => {
    const failed = {
      outcome: "failed",
      error: [
        { kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } },
        {
          kind: "plugin-conflict",
          detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
        },
      ],
    } as const;

    const parsed = createRunnerCallResultSchema({ value: projectionWriteSchema }).safeParse(failed);

    expect(parsed).toEqual({ success: true, data: failed });
  });

  it("refuses a failed envelope carrying one runner failure that is not in a list", () => {
    const parsed = createRunnerCallResultSchema({ value: projectionWriteSchema }).safeParse({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "unconverted", text: "crashed" } },
    });

    expect(parsed.success).toBe(false);
  });
});

import { assert, describe, expect, it, vi } from "vitest";

import {
  createDefaultJsoncParsePort,
  createDefaultJsoncTreePort,
  createJsoncParsePort,
  type JsoncProviderCall,
} from "./jsonc-parse.ts";

describe("createJsoncParsePort", () => {
  it("forwards the exact source once and preserves the provider value with no diagnostics", () => {
    const source = ' { "value": false } \r\n';
    const parsedValue = { marker: "unchanged" };
    const parseProvider = vi
      .fn<JsoncProviderCall<unknown>>()
      .mockReturnValue({ value: parsedValue, errors: [] });

    const parseOutcome = createJsoncParsePort({ parseProvider }).parse({ source });

    assert(parseOutcome.outcome === "ok");
    expect(parseOutcome.value).toBe(parsedValue);
    expect(parseProvider).toHaveBeenCalledExactlyOnceWith({ source: ' { "value": false } \r\n' });
  });

  it("refuses a recovered provider value when parsing returned diagnostics", () => {
    const parseProvider = vi.fn<JsoncProviderCall<unknown>>().mockReturnValue({
      value: { recovered: true },
      errors: [{ error: 3, offset: 8, length: 1 }],
    });

    const parseOutcome = createJsoncParsePort({ parseProvider }).parse({
      source: "diagnostic-bearing input",
    });

    expect(parseOutcome).toEqual({
      outcome: "failed",
      error: { detail: "JSONC parse error 3 at offset 8 (length 1)" },
    });
  });

  it("maps only the first diagnostic's code, offset and length to deterministic failure detail", () => {
    const parseProvider = vi.fn<JsoncProviderCall<unknown>>().mockReturnValue({
      value: undefined,
      errors: [
        { error: 4, offset: 12, length: 2 },
        { error: 7, offset: 20, length: 1 },
      ],
    });

    const parseOutcome = createJsoncParsePort({ parseProvider }).parse({
      source: "multiple-diagnostic input",
    });

    expect(parseOutcome).toEqual({
      outcome: "failed",
      error: { detail: "JSONC parse error 4 at offset 12 (length 2)" },
    });
  });

  it("returns unexpected provider failure as owned detail without escaping the result", () => {
    const parseProvider: JsoncProviderCall<unknown> = () => assert.fail("provider failed");

    const parseOutcome = createJsoncParsePort({ parseProvider }).parse({
      source: "provider input",
    });

    expect(parseOutcome).toEqual({ outcome: "failed", error: { detail: "provider failed" } });
  });
});

describe("createDefaultJsoncParsePort", () => {
  it("refuses a trailing comma unless told to allow one, as a lock file written with them needs", () => {
    const source = '{ "packages": { "zod": ["zod@4.4.3"], }, }';

    const refused = createDefaultJsoncParsePort({ trailingCommas: "refused" }).parse({ source });
    const allowed = createDefaultJsoncParsePort({ trailingCommas: "allowed" }).parse({ source });

    expect({ refused, allowed }).toEqual({
      refused: {
        outcome: "failed",
        error: { detail: expect.stringContaining("JSONC parse error") },
      },
      allowed: { outcome: "ok", value: { packages: { zod: ["zod@4.4.3"] } } },
    });
  });
});

describe("createDefaultJsoncTreePort", () => {
  it("gives each property its name, the name's span and its value's span", () => {
    const source = '{"tool": "1.2"}';

    const parsed = createDefaultJsoncTreePort({ trailingCommas: "refused" }).parse({ source });

    expect(parsed).toEqual({
      outcome: "ok",
      value: {
        kind: "object",
        span: { offset: 0, length: 15 },
        properties: [
          {
            key: "tool",
            keySpan: { offset: 1, length: 6 },
            value: { kind: "string", span: { offset: 9, length: 5 }, value: "1.2" },
          },
        ],
      },
    });
  });

  it.each([
    {
      name: "an array of numbers",
      source: "[1, 2]",
      tree: {
        kind: "array",
        span: { offset: 0, length: 6 },
        elements: [
          { kind: "number", span: { offset: 1, length: 1 }, value: 1 },
          { kind: "number", span: { offset: 4, length: 1 }, value: 2 },
        ],
      },
    },
    {
      name: "true",
      source: "true",
      tree: { kind: "true", span: { offset: 0, length: 4 } },
    },
    {
      name: "false",
      source: "false",
      tree: { kind: "false", span: { offset: 0, length: 5 } },
    },
    { name: "null", source: "null", tree: { kind: "null", span: { offset: 0, length: 4 } } },
  ])("gives $name its own tree", ({ source, tree }) => {
    const parsed = createDefaultJsoncTreePort({ trailingCommas: "refused" }).parse({ source });

    expect(parsed).toEqual({ outcome: "ok", value: tree });
  });

  it("refuses a property with no value as a parse error", () => {
    const source = '{"name"}';

    const parsed = createDefaultJsoncTreePort({ trailingCommas: "refused" }).parse({ source });

    expect(parsed).toEqual({
      outcome: "failed",
      error: { detail: "JSONC parse error 5 at offset 7 (length 1)" },
    });
  });

  it("refuses a recovered tree unless its trailing comma is allowed", () => {
    const source = '{"tool": "1.2",}';

    const refused = createDefaultJsoncTreePort({ trailingCommas: "refused" }).parse({ source });
    const allowed = createDefaultJsoncTreePort({ trailingCommas: "allowed" }).parse({ source });

    expect({ refused, allowed }).toEqual({
      refused: {
        outcome: "failed",
        error: { detail: "JSONC parse error 3 at offset 15 (length 1)" },
      },
      allowed: {
        outcome: "ok",
        value: {
          kind: "object",
          span: { offset: 0, length: 16 },
          properties: [
            {
              key: "tool",
              keySpan: { offset: 1, length: 6 },
              value: { kind: "string", span: { offset: 9, length: 5 }, value: "1.2" },
            },
          ],
        },
      },
    });
  });
});

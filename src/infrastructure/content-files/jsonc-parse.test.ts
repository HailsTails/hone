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
  it("keeps the offsets of property names and values in a parsed document", () => {
    const parsed = createDefaultJsoncTreePort({ trailingCommas: "refused" }).parse({
      source: '{"tool": "1.2"}',
    });

    expect(parsed).toMatchObject({
      outcome: "ok",
      value: {
        type: "object",
        children: [
          {
            type: "property",
            children: [
              { type: "string", offset: 1, value: "tool" },
              { type: "string", offset: 9, value: "1.2" },
            ],
          },
        ],
      },
    });
  });

  it("refuses a recovered tree unless its trailing comma is allowed", () => {
    const source = '{"tool": "1.2",}';

    const refused = createDefaultJsoncTreePort({ trailingCommas: "refused" }).parse({ source });
    const allowed = createDefaultJsoncTreePort({ trailingCommas: "allowed" }).parse({ source });

    expect({ refused, allowed }).toMatchObject({
      refused: {
        outcome: "failed",
        error: { detail: expect.stringContaining("JSONC parse error") },
      },
      allowed: {
        outcome: "ok",
        value: { type: "object", children: [{ type: "property", offset: 1 }] },
      },
    });
  });
});

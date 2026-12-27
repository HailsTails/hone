import { describe, expect, it } from "vitest";

import {
  eslintTextSchema,
  jsonTextSchema,
  unconvertedTextSchema,
} from "./passed-on-text-schema.ts";

describe("jsonTextSchema", () => {
  it("reads a parser's own words back with the parser they came from", () => {
    const parserText = { kind: "parser-text", parser: "json", text: "Unexpected token }" };

    const parsed = jsonTextSchema.safeParse(parserText);

    expect(parsed).toEqual({ success: true, data: parserText });
  });

  it("refuses words from a parser it doesn't list", () => {
    const parserText = { kind: "parser-text", parser: "yaml", text: "bad indentation" };

    const parsed = jsonTextSchema.safeParse(parserText);

    expect(parsed.success).toBe(false);
  });
});

describe("eslintTextSchema", () => {
  it("reads ESLint's own words back as ESLint's", () => {
    const eslintText = { kind: "parser-text", parser: "eslint", text: "visitor is not a function" };

    const parsed = eslintTextSchema.safeParse(eslintText);

    expect(parsed).toEqual({ success: true, data: eslintText });
  });

  it("refuses another parser's words", () => {
    const jsonText = { kind: "parser-text", parser: "json", text: "Unexpected token }" };

    const parsed = eslintTextSchema.safeParse(jsonText);

    expect(parsed.success).toBe(false);
  });
});

describe("unconvertedTextSchema", () => {
  it("reads words that no typed case carries yet back as they are", () => {
    const unconverted = { kind: "unconverted", text: "ESLint exited 2" };

    const parsed = unconvertedTextSchema.safeParse(unconverted);

    expect(parsed).toEqual({ success: true, data: unconverted });
  });
});

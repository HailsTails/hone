import { describe, expect, it } from "vitest";

import { parserTextSchema, unconvertedTextSchema } from "./passed-on-text-schema.ts";

describe("parserTextSchema", () => {
  it("reads a parser's own words back with the parser they came from", () => {
    const parserText = { kind: "parser-text", parser: "json", text: "Unexpected token }" };

    const parsed = parserTextSchema.safeParse(parserText);

    expect(parsed).toEqual({ success: true, data: parserText });
  });

  it("refuses words from a parser it doesn't list", () => {
    const parserText = { kind: "parser-text", parser: "yaml", text: "bad indentation" };

    const parsed = parserTextSchema.safeParse(parserText);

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

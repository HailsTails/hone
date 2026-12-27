import { describe, expect, it } from "vitest";

import {
  eslintTextSchema,
  jsonTextSchema,
  nodeTextSchema,
  oxlintTextSchema,
  toolTextSchema,
  typescriptTextSchema,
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

describe("nodeTextSchema", () => {
  it("reads Node's own words back as Node's", () => {
    const nodeText = { kind: "parser-text", parser: "node", text: "ENOENT" };

    const parsed = nodeTextSchema.safeParse(nodeText);

    expect(parsed).toEqual({ success: true, data: nodeText });
  });

  it("refuses another parser's words", () => {
    const jsonText = { kind: "parser-text", parser: "json", text: "Unexpected token }" };

    const parsed = nodeTextSchema.safeParse(jsonText);

    expect(parsed.success).toBe(false);
  });
});

describe("typescriptTextSchema", () => {
  it("reads TypeScript's own words back as TypeScript's", () => {
    const typescriptText = { kind: "parser-text", parser: "typescript", text: "Debug Failure" };

    const parsed = typescriptTextSchema.safeParse(typescriptText);

    expect(parsed).toEqual({ success: true, data: typescriptText });
  });

  it("refuses another parser's words", () => {
    const oxlintText = { kind: "parser-text", parser: "oxlint", text: "Invalid tsconfig" };

    const parsed = typescriptTextSchema.safeParse(oxlintText);

    expect(parsed.success).toBe(false);
  });
});

describe("oxlintTextSchema", () => {
  it("reads Oxlint's own words back as Oxlint's", () => {
    const oxlintText = { kind: "parser-text", parser: "oxlint", text: "Invalid tsconfig" };

    const parsed = oxlintTextSchema.safeParse(oxlintText);

    expect(parsed).toEqual({ success: true, data: oxlintText });
  });

  it("refuses another parser's words", () => {
    const typescriptText = { kind: "parser-text", parser: "typescript", text: "Debug Failure" };

    const parsed = oxlintTextSchema.safeParse(typescriptText);

    expect(parsed.success).toBe(false);
  });
});

describe("toolTextSchema", () => {
  it.each(["eslint", "oxlint", "typescript"])(
    "reads the words of %s back with the tool's name",
    (parser) => {
      const toolText = { kind: "parser-text", parser, text: "a rule threw" };

      const parsed = toolTextSchema.safeParse(toolText);

      expect(parsed).toEqual({ success: true, data: toolText });
    },
  );

  it("refuses the words of a parser that is no tool a runner drives", () => {
    const jsonText = { kind: "parser-text", parser: "json", text: "Unexpected token }" };

    const parsed = toolTextSchema.safeParse(jsonText);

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

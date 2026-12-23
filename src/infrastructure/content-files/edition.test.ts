import { describe, expect, it } from "vitest";

import { readDocumentFields } from "./document-fields.ts";
import { clauseEditionsSchema, editionSchema, FIRST_EDITION } from "./edition.ts";

describe("editionSchema", () => {
  it.each(["1", "2", "10"])("accepts %j", (text) => {
    const parsed = editionSchema.safeParse(text);

    expect(parsed).toEqual({ success: true, data: text });
  });

  it.each(["", "0", "01", "1.0", "v2", "latest", 2])("refuses %j", (text) => {
    const parsed = editionSchema.safeParse(text);

    expect(parsed.success).toBe(false);
  });

  it("names the form that text of another shape breaks", () => {
    const read = readDocumentFields({ schema: editionSchema, document: "v2" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: [], refusal: { kind: "text-misformed", form: "edition" } },
      ],
    });
  });
});

describe("FIRST_EDITION", () => {
  it("names the first edition", () => {
    expect(FIRST_EDITION).toBe("1");
  });
});

describe("clauseEditionsSchema", () => {
  it("is the first edition alone when a piece declares none", () => {
    const editions = clauseEditionsSchema.parse(undefined);

    expect(editions).toEqual({
      declared: ["1"],
      default: "1",
      latest: "1",
    });
  });

  it("defaults to the first declared edition and reaches the last", () => {
    const editions = clauseEditionsSchema.parse(["1", "2", "3"]);

    expect(editions).toEqual({
      declared: ["1", "2", "3"],
      default: "1",
      latest: "3",
    });
  });

  it("keeps a single declared edition as both default and latest", () => {
    const editions = clauseEditionsSchema.parse(["2"]);

    expect(editions).toEqual({
      declared: ["2"],
      default: "2",
      latest: "2",
    });
  });

  it.each([
    { name: "empty", editions: [] },
    { name: "descending", editions: ["2", "1"] },
    { name: "repeated", editions: ["1", "1"] },
    { name: "numerically unordered", editions: ["2", "10", "3"] },
    { name: "malformed", editions: ["1", "two"] },
  ])("refuses a $name list", ({ editions }) => {
    const parsed = clauseEditionsSchema.safeParse(editions);

    expect(parsed.success).toBe(false);
  });

  it("says nothing of the order of a list holding text that is no edition", () => {
    const read = readDocumentFields({ schema: clauseEditionsSchema, document: ["2", "one"] });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [1],
          refusal: { kind: "text-misformed", form: "edition" },
        },
      ],
    });
  });
});

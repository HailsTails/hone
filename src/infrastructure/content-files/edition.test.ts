import { describe, expect, it } from "vitest";

import { readDocumentFields } from "./document-fields.ts";
import {
  declaredEditionsSchema,
  editionSchema,
  FIRST_EDITION,
  mapEditionsToRefusedFields,
} from "./edition.ts";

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

describe("declaredEditionsSchema", () => {
  it("is the first edition alone when a piece declares none", () => {
    const editions = declaredEditionsSchema.parse(undefined);

    expect(editions).toEqual({
      declared: ["1"],
      default: "1",
      latest: "1",
    });
  });

  it("defaults to the first declared edition and reaches the last", () => {
    const editions = declaredEditionsSchema.parse(["1", "2", "3"]);

    expect(editions).toEqual({
      declared: ["1", "2", "3"],
      default: "1",
      latest: "3",
    });
  });

  it("keeps a single declared edition as both default and latest", () => {
    const editions = declaredEditionsSchema.parse(["2"]);

    expect(editions).toEqual({
      declared: ["2"],
      default: "2",
      latest: "2",
    });
  });

  it.each([
    { name: "empty", editions: [] },
    { name: "malformed", editions: ["1", "two"] },
  ])("refuses a $name list", ({ editions }) => {
    const parsed = declaredEditionsSchema.safeParse(editions);

    expect(parsed.success).toBe(false);
  });

  it("says nothing of the order of a list holding text that is no edition", () => {
    const read = readDocumentFields({ schema: declaredEditionsSchema, document: ["2", "one"] });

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

describe("mapEditionsToRefusedFields", () => {
  it("refuses nothing in ascending editions", () => {
    const editions = declaredEditionsSchema.parse(["1", "2", "10"]);

    const refused = mapEditionsToRefusedFields({ editions, path: ["editions"] });

    expect(refused).toEqual([]);
  });

  it("refuses each edition that does not rise above its neighbour, at its own place", () => {
    const editions = declaredEditionsSchema.parse(["2", "10", "3", "3"]);

    const refused = mapEditionsToRefusedFields({ editions, path: ["checks", 0, "editions"] });

    expect(refused).toEqual([
      {
        kind: "field-refused",
        path: ["checks", 0, "editions", 2],
        refusal: { kind: "entry-out-of-order", previous: "10" },
      },
      {
        kind: "field-refused",
        path: ["checks", 0, "editions", 3],
        refusal: { kind: "entry-out-of-order", previous: "3" },
      },
    ]);
  });
});

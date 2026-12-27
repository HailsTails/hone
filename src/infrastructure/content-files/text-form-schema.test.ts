import { describe, expect, it } from "vitest";

import { readDocumentFields } from "./document-fields.ts";
import { createReadTextSchema } from "./text-form-schema.ts";

describe("createReadTextSchema", () => {
  const NUMBERS: ReadonlyMap<string, number> = new Map([["one", 1]]);

  const schema = createReadTextSchema({
    form: "recorded-reach",
    readText: (text) => NUMBERS.get(text),
  });

  it("gives what the text reads as", () => {
    const read = readDocumentFields({ schema, document: "one" });

    expect(read).toEqual({ outcome: "ok", value: 1 });
  });

  it("refuses text that cannot be read, naming the form", () => {
    const read = readDocumentFields({ schema, document: "two" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "recorded-reach" },
        },
      ],
    });
  });
});

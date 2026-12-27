import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../content-files/document-fields.ts";
import { commitSchema } from "./commit.ts";

describe("commitSchema", () => {
  it("parses a complete lowercase commit name to the same text", () => {
    const parsed = commitSchema.safeParse("0123456789abcdef0123456789abcdef01234567");

    expect(parsed).toEqual({ success: true, data: "0123456789abcdef0123456789abcdef01234567" });
  });

  it.each(["", "origin/main", "0123456", "0123456789ABCDEF0123456789ABCDEF01234567"])(
    "refuses %j",
    (text) => {
      const parsed = commitSchema.safeParse(text);

      expect(parsed.success).toBe(false);
    },
  );

  it("names the form that text of another shape breaks", () => {
    const read = readDocumentFields({ schema: commitSchema, document: "0123456" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: [], refusal: { kind: "text-misformed", form: "commit" } },
      ],
    });
  });
});

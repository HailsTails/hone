import { describe, expect, it } from "vitest";

import { readVersionOneDocumentFields } from "./version-one-document-fields.ts";
import { clauseIdSchema, disciplineIdSchema } from "./version-one-identifier-schemas.ts";

describe("disciplineIdSchema", () => {
  it.each(["CD-14", "CD-7a", "PD-1", "ABCD-123"])("accepts %j", (text) => {
    const parsed = disciplineIdSchema.safeParse(text);

    expect(parsed).toEqual({ success: true, data: text });
  });

  it.each([
    "",
    "cd-14",
    "C-14",
    "ABCDE-1",
    "CD-",
    "CD14",
    "CD-14ab",
    "CD-14A",
    "CD-x",
    "CD-14#no-class-syntax",
  ])("refuses %j", (text) => {
    const parsed = disciplineIdSchema.safeParse(text);

    expect(parsed.success).toBe(false);
  });

  it("names the form that text of another shape breaks", () => {
    const read = readVersionOneDocumentFields({ schema: disciplineIdSchema, document: "cd-14" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "discipline-id" },
        },
      ],
    });
  });
});

describe("clauseIdSchema", () => {
  it.each(["no-class-syntax", "no-tmp-files", "a1"])("accepts %j", (text) => {
    const parsed = clauseIdSchema.safeParse(text);

    expect(parsed).toEqual({ success: true, data: text });
  });

  it.each(["", "No-class", "1st-clause", "-clause", "no_class", "no class", "no#class"])(
    "refuses %j",
    (text) => {
      const parsed = clauseIdSchema.safeParse(text);

      expect(parsed.success).toBe(false);
    },
  );

  it("names the form that text of another shape breaks", () => {
    const read = readVersionOneDocumentFields({ schema: clauseIdSchema, document: "No-class" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: [], refusal: { kind: "text-misformed", form: "clause-id" } },
      ],
    });
  });
});

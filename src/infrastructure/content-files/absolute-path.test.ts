import { describe, expect, it } from "vitest";

import { absolutePathSchema } from "./absolute-path.ts";
import { readDocumentFields } from "./document-fields.ts";

describe("absolutePathSchema", () => {
  it.each(["/x/y", "/home/user/repo", "C:\\x", "C:/x", "D:\\repo\\a.ts"])("accepts %j", (text) => {
    const parsed = absolutePathSchema.safeParse(text);

    expect(parsed.success).toBe(true);
  });

  it("keeps a drive path as given", () => {
    const parsed = absolutePathSchema.parse("D:\\repo\\a.ts");

    expect(parsed).toBe("D:\\repo\\a.ts");
  });

  it.each(["", "x/y", "./x", "../x", "repo", "x\\y"])("refuses %j", (text) => {
    const parsed = absolutePathSchema.safeParse(text);

    expect(parsed.success).toBe(false);
  });

  it("names the form that text of another shape breaks", () => {
    const read = readDocumentFields({ schema: absolutePathSchema, document: "x/y" });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "absolute-path" },
        },
      ],
    });
  });
});

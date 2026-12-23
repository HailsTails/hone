import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../../../content-files/document-fields.ts";
import { checkAddressSchema } from "./check-address-schema.ts";

describe("checkAddressSchema", () => {
  it("reads a symptom and check address", () => {
    const parsed = checkAddressSchema.safeParse("loop-keyword#loop-statement");

    expect(parsed).toEqual({ success: true, data: "loop-keyword#loop-statement" });
  });

  it("refuses text with no check named after the symptom, as no check address", () => {
    const document = "loop-keyword";

    const read = readDocumentFields({ schema: checkAddressSchema, document });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "check-address" },
        },
      ],
    });
  });
});

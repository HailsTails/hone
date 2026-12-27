import { describe, expect, it } from "vitest";

import { clauseAddressTextSchema } from "../discipline-exceptions-folder/clause-address.ts";
import { readVersionOneDocumentFields } from "./version-one-document-fields.ts";

describe("readVersionOneDocumentFields", () => {
  it("names a form only version 1's files have", () => {
    const read = readVersionOneDocumentFields({
      schema: clauseAddressTextSchema,
      document: "claimed-type#cast-to-any",
    });

    expect(read).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: [],
          refusal: { kind: "text-misformed", form: "clause-address" },
        },
      ],
    });
  });
});

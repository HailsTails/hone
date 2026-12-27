import { describe, expect, it } from "vitest";

import { readDocumentFields } from "../../content-files/document-fields.ts";
import { sightWireSchema } from "./clause-sight-wire.ts";

describe("sightWireSchema", () => {
  it("refuses a method whose outcome no symptom sees", () => {
    const sight = readDocumentFields({
      schema: sightWireSchema,
      document: { kind: "method", recipe: "result-union", outcomeSeenBy: [] },
    });

    expect(sight).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["outcomeSeenBy"],
          refusal: { kind: "list-too-short", minimum: 1 },
        },
      ],
    });
  });

  it("refuses a sight by form that names no form", () => {
    const sight = readDocumentFields({
      schema: sightWireSchema,
      document: { kind: "symptom-by-form", forms: [] },
    });

    expect(sight).toEqual({
      outcome: "failed",
      error: [
        { kind: "field-refused", path: ["forms"], refusal: { kind: "list-too-short", minimum: 1 } },
      ],
    });
  });
});

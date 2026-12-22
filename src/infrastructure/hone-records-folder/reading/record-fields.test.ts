import { describe, expect, it } from "vitest";

import { debtWireSchema, statedAuthorisedLocationWireSchema } from "../records-wire.ts";
import { readRecordFields } from "./record-fields.ts";

describe("readRecordFields", () => {
  it("gives the fields the record's form reads", () => {
    const fields = readRecordFields({
      schema: debtWireSchema,
      entry: { answers: "claimed-type", file: "src/a.ts" },
    });

    expect(fields).toEqual({
      outcome: "ok",
      value: { answers: { reaches: "whole-symptom", symptom: "claimed-type" }, file: "src/a.ts" },
    });
  });

  it("names the version 2 field for each field written under its version 1 name", () => {
    const why = { why: "Why?", because: "Because.", evidence: "src/a.ts:3" };

    const fields = readRecordFields({
      schema: statedAuthorisedLocationWireSchema,
      entry: {
        symptom: "claimed-type#cast-expressions",
        answers: "claimed-type#cast-expressions",
        file: "src/a.ts",
        case: "gives-a-value-its-type",
        owes: "declared-not-asserted",
        whyChain: { whys: [why, why, why, why, why], rootCheck: "src/a.ts:3" },
      },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["whyChain", "rootCheck"],
          refusal: { kind: "key-renamed", to: "whyChain.rootEvidence" },
        },
        {
          kind: "field-refused",
          path: ["symptom"],
          refusal: { kind: "key-renamed", to: "answers" },
        },
      ],
    });
  });

  it("refuses any other key a record does not hold as one not allowed", () => {
    const fields = readRecordFields({
      schema: debtWireSchema,
      entry: { answers: "claimed-type", file: "src/a.ts", rootCheck: "src/a.ts:3" },
    });

    expect(fields).toEqual({
      outcome: "failed",
      error: [{ kind: "field-refused", path: ["rootCheck"], refusal: { kind: "key-not-allowed" } }],
    });
  });
});

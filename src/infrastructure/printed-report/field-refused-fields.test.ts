import { describe, expect, it } from "vitest";

import { type FieldRefusal, TEXT_FORMS } from "../../domain/report/field-refused.ts";
import { mapFieldRefusedToFields, TEXT_FORM_REFUSALS } from "./field-refused-fields.ts";

describe("mapFieldRefusedToFields", () => {
  it.each<{ readonly refusal: FieldRefusal; readonly given: readonly unknown[] }>([
    { refusal: { kind: "missing" }, given: [expect.any(String)] },
    { refusal: { kind: "wrong-type", type: "integer" }, given: [expect.any(String), "integer"] },
    { refusal: { kind: "text-too-short", minimum: 7 }, given: [expect.stringMatching(/\b7\b/u)] },
    { refusal: { kind: "list-too-short", minimum: 7 }, given: [expect.stringMatching(/\b7\b/u)] },
    { refusal: { kind: "list-too-long", maximum: 7 }, given: [expect.stringMatching(/\b7\b/u)] },
    { refusal: { kind: "number-too-small", minimum: 7 }, given: [expect.stringMatching(/\b7\b/u)] },
    {
      refusal: { kind: "value-not-allowed", allowed: [1, "2"] },
      given: [expect.any(String), expect.stringMatching(/^1 .*"2"$/u)],
    },
    { refusal: { kind: "fits-no-form" }, given: [expect.any(String)] },
    { refusal: { kind: "key-not-allowed" }, given: [expect.any(String)] },
    {
      refusal: { kind: "key-renamed", to: "answers" },
      given: [expect.any(String), "answers", expect.any(String)],
    },
    {
      refusal: { kind: "entry-out-of-order", previous: "10" },
      given: [expect.stringMatching(/\b10\b/u)],
    },
    {
      refusal: { kind: "kind-unlike-default", expected: "boolean" },
      given: [expect.stringContaining("a boolean")],
    },
    { refusal: { kind: "default-not-a-choice" }, given: [expect.any(String)] },
    { refusal: { kind: "setting-reserved-for-editions" }, given: [expect.any(String)] },
    { refusal: { kind: "setting-held-by-implementation" }, given: [expect.any(String)] },
    {
      refusal: { kind: "left-out-when-types-read" },
      given: [expect.stringContaining('"types": "read"')],
    },
    { refusal: { kind: "value-repeated", first: 4 }, given: [expect.stringMatching(/\b4$/u)] },
    {
      refusal: { kind: "differs-from-folder", folder: "naming" },
      given: [expect.any(String), "naming"],
    },
    {
      refusal: { kind: "clause-undeclared", discipline: "naming" },
      given: [expect.any(String), "naming"],
    },
    {
      refusal: { kind: "case-edition-undeclared", edition: "3", sourceCase: "flags-a-cast" },
      given: [expect.stringMatching(/ 3, .*flags-a-cast /u)],
    },
  ])("gives a field refused as $refusal.kind at its path with its data", ({ refusal, given }) => {
    const fields = mapFieldRefusedToFields({
      field: { kind: "field-refused", path: ["records", 3, "file"], refusal },
      whole: "record",
    });

    expect(fields).toEqual(["records.3.file", ...given]);
  });

  it.each(TEXT_FORMS)("gives the form %s its own text", (form) => {
    const fields = mapFieldRefusedToFields({
      field: { kind: "field-refused", path: ["file"], refusal: { kind: "text-misformed", form } },
      whole: "record",
    });

    expect(fields).toEqual(["file", TEXT_FORM_REFUSALS[form]]);
  });

  it("names the whole as it is told to when the path is empty", () => {
    const fields = mapFieldRefusedToFields({
      field: { kind: "field-refused", path: [], refusal: { kind: "missing" } },
      whole: "record",
    });

    expect(fields).toEqual(["record", expect.any(String)]);
  });
});

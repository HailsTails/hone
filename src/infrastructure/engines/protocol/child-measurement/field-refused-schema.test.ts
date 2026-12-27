import { describe, expect, it } from "vitest";

import {
  FIELD_TYPES,
  type FieldRefusal,
  type FieldRefused,
  TEXT_FORMS,
} from "../../../../domain/report/field-refused.ts";
import { JSON_KINDS } from "../../../../domain/settings/json-values/json-kind.ts";
import { fieldRefusedSchema } from "./field-refused-schema.ts";

describe("fieldRefusedSchema", () => {
  it.each<FieldRefusal>([
    { kind: "missing" },
    { kind: "text-too-short", minimum: 7 },
    { kind: "list-too-short", minimum: 7 },
    { kind: "list-too-long", maximum: 7 },
    { kind: "number-too-small", minimum: 7 },
    { kind: "value-not-allowed", allowed: [1, "none-yet"] },
    { kind: "fits-no-form" },
    { kind: "key-not-allowed" },
    { kind: "key-renamed", to: "answers" },
    { kind: "entry-out-of-order", previous: "10" },
    { kind: "default-not-a-choice" },
    { kind: "setting-reserved-for-editions" },
    { kind: "setting-held-by-implementation" },
    { kind: "left-out-when-types-read" },
    { kind: "value-repeated", first: 4 },
    { kind: "differs-from-folder", folder: "naming" },
    { kind: "clause-undeclared", discipline: "naming" },
    { kind: "case-edition-undeclared", edition: "3", sourceCase: "flags-a-cast" },
  ])("reads a field refused as $kind back with its data", (refusal) => {
    const field: FieldRefused = { kind: "field-refused", path: ["clauses", 0], refusal };

    const parsed = fieldRefusedSchema.safeParse(field);

    expect(parsed).toEqual({ success: true, data: field });
  });

  it.each(FIELD_TYPES)("reads back a field that must be of type %s", (type) => {
    const field: FieldRefused = {
      kind: "field-refused",
      path: ["clauses", 0],
      refusal: { kind: "wrong-type", type },
    };

    const parsed = fieldRefusedSchema.safeParse(field);

    expect(parsed).toEqual({ success: true, data: field });
  });

  it.each(JSON_KINDS)("reads back a choice that must be of the default's kind, %s", (expected) => {
    const field: FieldRefused = {
      kind: "field-refused",
      path: ["checkSettings", "mode", "choices", 1],
      refusal: { kind: "kind-unlike-default", expected },
    };

    const parsed = fieldRefusedSchema.safeParse(field);

    expect(parsed).toEqual({ success: true, data: field });
  });

  it.each(TEXT_FORMS)("reads back a field whose text must be of the form %s", (form) => {
    const field: FieldRefused = {
      kind: "field-refused",
      path: ["clauses", 0],
      refusal: { kind: "text-misformed", form },
    };

    const parsed = fieldRefusedSchema.safeParse(field);

    expect(parsed).toEqual({ success: true, data: field });
  });

  it.each([
    { name: "of a type Hone doesn't name", refusal: { kind: "wrong-type", type: "tuple" } },
    { name: "of a form Hone doesn't name", refusal: { kind: "text-misformed", form: "a-form" } },
  ])("refuses a field that must be $name", ({ refusal }) => {
    const parsed = fieldRefusedSchema.safeParse({
      kind: "field-refused",
      path: ["clauses", 0],
      refusal,
    });

    expect(parsed.success).toBe(false);
  });
});

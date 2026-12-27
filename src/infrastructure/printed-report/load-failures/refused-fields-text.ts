import type { FieldRefused } from "../../../domain/json-values/field-refused.ts";
import { mapFieldRefusedToFields } from "../field-refused-fields.ts";

export const WHOLE_FILE = "the whole file";

export const mapTextsToLines = (request: { readonly texts: readonly string[] }): string =>
  request.texts.map((text) => `✖ ${text}`).join("\n");

export const mapRefusedFieldsToLines = (request: {
  readonly fields: readonly FieldRefused[];
  readonly whole: string;
}): string =>
  mapTextsToLines({
    texts: request.fields.map((field) =>
      mapFieldRefusedToFields({ field, whole: request.whole }).join(" "),
    ),
  });

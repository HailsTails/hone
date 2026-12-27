import type { z } from "zod";

import type { FieldRefused } from "../../../domain/json-values/field-refused.ts";
import type { Result } from "../../../domain/result.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";

const VERSION_ONE_NAMES: ReadonlyMap<string, string> = new Map([
  ["symptom", "answers"],
  ["whyChain.rootCheck", "whyChain.rootEvidence"],
]);

const mapFieldToRenamed = (field: FieldRefused): FieldRefused => {
  const to = VERSION_ONE_NAMES.get(field.path.join("."));
  return to === undefined ? field : { ...field, refusal: { kind: "key-renamed", to } };
};

export const readRecordFields = <Schema extends z.ZodType>(request: {
  readonly schema: Schema;
  readonly entry: unknown;
}): Result<z.output<Schema>, readonly FieldRefused[]> => {
  const fields = readDocumentFields({ schema: request.schema, document: request.entry });
  return fields.outcome === "ok"
    ? fields
    : { outcome: "failed", error: fields.error.map(mapFieldToRenamed) };
};

import { z } from "zod";

import type { LayersObjectFormReading } from "../../application/ports/settings/settings-file-format.ts";
import { OBJECT_FORM_ROLES } from "../../domain/records/upgrade/layers-mapping.ts";
import type { DeclaredLayer } from "../../domain/settings/conventions.ts";
import { readDocumentFields } from "../content-files/document-fields.ts";

const objectSchema = z.record(z.string(), z.unknown());

const objectFormSchema = z.object({
  layers: z.partialRecord(z.enum(OBJECT_FORM_ROLES), z.array(z.string())),
});

export const readLayersObjectForm = (request: {
  readonly document: unknown;
}): LayersObjectFormReading => {
  const held = objectSchema.safeParse(request.document);
  if (!held.success || !objectSchema.safeParse(held.data["layers"]).success) {
    return { kind: "not-object-form" };
  }
  const form = readDocumentFields({ schema: objectFormSchema, document: request.document });
  return form.outcome === "ok"
    ? { kind: "object-form", layers: form.value.layers }
    : { kind: "malformed", fields: form.error };
};

export const mapLayersToDocument = (request: {
  readonly document: unknown;
  readonly layers: readonly DeclaredLayer[];
}): unknown => {
  const held = objectSchema.safeParse(request.document);
  return held.success
    ? Object.fromEntries(
        Object.entries(held.data).flatMap(([setting, given]): (readonly [string, unknown])[] => {
          if (setting !== "layers") return [[setting, given]];
          return request.layers.length === 0 ? [] : [["layers", request.layers]];
        }),
      )
    : request.document;
};

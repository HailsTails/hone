import { z } from "zod";

import type {
  DocumentEntry,
  LayersObjectFormPort,
} from "../../application/ports/upgrade/layers-object-form.ts";
import { OBJECT_FORM_ROLES } from "../../domain/records/upgrade/layers-mapping.ts";
import { readDocumentFields } from "../content-files/document-fields.ts";

const objectSchema = z.record(z.string(), z.unknown());

const objectFormSchema = z.object({
  layers: z.partialRecord(z.enum(OBJECT_FORM_ROLES), z.array(z.string())),
});

export const LAYERS_OBJECT_FORM: LayersObjectFormPort = {
  read: (document) => {
    const held = objectSchema.safeParse(document);
    if (!held.success || !objectSchema.safeParse(held.data["layers"]).success) {
      return { kind: "not-object-form" };
    }
    const form = readDocumentFields({ schema: objectFormSchema, document });
    return form.outcome === "ok"
      ? { kind: "object-form", layers: form.value.layers, entries: Object.entries(held.data) }
      : { kind: "malformed", fields: form.error };
  },
  write: (request) =>
    request.entries.flatMap((entry): DocumentEntry[] => {
      if (entry[0] !== "layers") return [entry];
      return request.layers.length === 0 ? [] : [["layers", request.layers]];
    }),
};

import { z } from "zod";

import type {
  DocumentEntry,
  LayersObjectFormPort,
} from "../../application/ports/upgrade/layers-object-form.ts";
import { OBJECT_FORM_ROLES } from "../../domain/records/upgrade/layers-mapping.ts";

const objectSchema = z.record(z.string(), z.unknown());

const objectFormLayersSchema = z.partialRecord(z.enum(OBJECT_FORM_ROLES), z.array(z.string()));

export const LAYERS_OBJECT_FORM: LayersObjectFormPort = {
  read: (document) => {
    const held = objectSchema.safeParse(document);
    if (!held.success || !objectSchema.safeParse(held.data["layers"]).success) {
      return { kind: "not-object-form" };
    }
    const layers = objectFormLayersSchema.safeParse(held.data["layers"]);
    return layers.success
      ? { kind: "object-form", layers: layers.data, entries: Object.entries(held.data) }
      : { kind: "malformed", detail: z.prettifyError(layers.error) };
  },
  write: (request) =>
    request.entries.flatMap((entry): DocumentEntry[] => {
      if (entry[0] !== "layers") return [entry];
      return request.layers.length === 0 ? [] : [["layers", request.layers]];
    }),
};

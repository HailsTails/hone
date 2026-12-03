import { z } from "zod";

import type { LayersObjectFormPort } from "../../application/ports/upgrade/layers-object-form.ts";

const objectFormFoldersSchema = z.array(z.string()).optional();

const objectFormDocumentSchema = z.looseObject({
  layers: z.record(z.string(), z.unknown()),
});

const objectFormLayersSchema = z.strictObject({
  domain: objectFormFoldersSchema,
  application: objectFormFoldersSchema,
  adapters: objectFormFoldersSchema,
});

export const LAYERS_OBJECT_FORM: LayersObjectFormPort = {
  read: (document) => {
    const held = objectFormDocumentSchema.safeParse(document);
    if (!held.success) return { kind: "not-object-form" };
    const layers = objectFormLayersSchema.safeParse(held.data.layers);
    return layers.success
      ? { kind: "object-form", layers: layers.data, document: held.data }
      : { kind: "malformed", detail: z.prettifyError(layers.error) };
  },
  write: (request) => {
    const rest = Object.fromEntries(
      Object.entries(request.document).filter(([key]) => key !== "layers"),
    );
    return request.layers.length === 0 ? rest : { ...rest, layers: request.layers };
  },
};

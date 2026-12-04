import { z } from "zod";

import { LAYER_ROLES, type Layer } from "../../domain/settings/conventions.ts";
import { brandedRepoPathSchema, repoPathTextSchema } from "../hone-records-folder/repo-path.ts";

const LAYER_NAME = /^[\w-]+$/;

const layerFolderSchema = brandedRepoPathSchema({
  text: repoPathTextSchema.refine((folder) => !folder.includes("*"), {
    error: "a layer lists folders git tracks, not globs",
  }),
});

const layerWireSchema = z.strictObject({
  name: z.string().regex(LAYER_NAME, { error: "a layer name is one name part, such as domain" }),
  role: z.enum(LAYER_ROLES),
  folders: z.array(layerFolderSchema).min(1),
  reaches: z.array(z.string()).optional(),
});

type LayerWire = z.infer<typeof layerWireSchema>;

const mapValuesToRepeated = (values: readonly string[]): readonly string[] =>
  values.filter((listed, position) => values.indexOf(listed) !== position);

const mapLayerToReachRefusals = (request: {
  readonly layer: LayerWire;
  readonly earlier: readonly string[];
}): readonly string[] => {
  const reaches = request.layer.reaches ?? [];
  return [
    ...reaches
      .filter((reached) => !request.earlier.includes(reached))
      .map(
        (reached) =>
          `${request.layer.name} reaches ${reached}, which is not listed before it; a layer reaches only earlier layers`,
      ),
    ...mapValuesToRepeated(reaches).map(
      (reached) => `${request.layer.name} reaches ${reached} more than once`,
    ),
  ];
};

const mapLayersToRefusals = (layers: readonly LayerWire[]): readonly string[] => {
  const names = layers.map(({ name }) => name);
  return [
    ...mapValuesToRepeated(names).map(
      (name) => `${name} names more than one layer; a layer name is used once`,
    ),
    ...mapValuesToRepeated(layers.flatMap(({ folders }) => folders)).map(
      (folder) => `${folder} is listed more than once; a folder belongs to one layer, once`,
    ),
    ...layers.flatMap((layer, index) =>
      mapLayerToReachRefusals({ layer, earlier: names.slice(0, index) }),
    ),
  ];
};

const mapLayerWireToLayer = (request: {
  readonly layer: LayerWire;
  readonly earlier: readonly string[];
}): Layer => ({
  name: request.layer.name,
  role: request.layer.role,
  folders: request.layer.folders,
  reaches: request.layer.reaches ?? request.earlier,
});

export const layersWireSchema = z
  .array(layerWireSchema)
  .min(1, { error: "layers lists at least one layer" })
  .superRefine((layers, context) => {
    mapLayersToRefusals(layers).forEach((message) => {
      context.addIssue({ code: "custom", message });
    });
  })
  .transform((layers): readonly Layer[] =>
    layers.map((layer, index) =>
      mapLayerWireToLayer({
        layer,
        earlier: layers.slice(0, index).map(({ name }) => name),
      }),
    ),
  );

export const objectFormLayersSchema = z.strictObject({
  domain: z.unknown().optional(),
  application: z.unknown().optional(),
  adapters: z.unknown().optional(),
});

export type LayerWireEntry = {
  readonly name: string;
  readonly role: Layer["role"];
  readonly folders: readonly string[];
  readonly reaches?: readonly string[];
};

const mapReachesToWireForm = (request: {
  readonly reaches: readonly string[];
  readonly earlier: readonly string[];
}): "implied" | "written" =>
  request.reaches.length === request.earlier.length &&
  request.earlier.every((name) => request.reaches.includes(name))
    ? "implied"
    : "written";

export const mapLayersToWire = (layers: readonly Layer[]): readonly LayerWireEntry[] =>
  layers.map(({ name, role, folders, reaches }, index) => {
    const earlier = layers.slice(0, index).map((layer) => layer.name);
    return mapReachesToWireForm({ reaches, earlier }) === "implied"
      ? { name, role, folders }
      : { name, role, folders, reaches };
  });

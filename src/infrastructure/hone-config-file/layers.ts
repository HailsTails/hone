import { z } from "zod";

import type { TextForm } from "../../domain/report/field-refused.ts";
import { type DeclaredLayer, LAYER_ROLES, type Layer } from "../../domain/settings/conventions.ts";
import type { LayersFault } from "../../domain/settings/settings-fault.ts";
import { literalRepoPathSchema } from "../hone-records-folder/repo-path.ts";
import { NAME_PART } from "./name-part.ts";

const layerWireSchema = z.strictObject({
  name: z.stringFormat<TextForm>("layer-name", NAME_PART),
  role: z.enum(LAYER_ROLES),
  folders: z.array(literalRepoPathSchema).min(1),
  reaches: z.array(z.string()).exactOptional(),
});

type LayerWire = z.infer<typeof layerWireSchema>;

const mapValuesToRepeated = (values: readonly string[]): readonly string[] =>
  values.filter(
    (listed, position) =>
      values.indexOf(listed) === position && values.lastIndexOf(listed) !== position,
  );

const mapLayerToReachFaults = (request: {
  readonly layer: Layer;
  readonly earlier: readonly string[];
}): readonly LayersFault[] => {
  const { name: layer, reaches } = request.layer;
  return [
    ...reaches
      .filter((reached) => !request.earlier.includes(reached))
      .map((reached): LayersFault => ({ kind: "later-layer-reached", layer, reached })),
    ...mapValuesToRepeated(reaches).map((reached): LayersFault => ({
      kind: "layer-reached-twice",
      layer,
      reached,
    })),
  ];
};

export const mapLayersToFaults = (layers: readonly Layer[]): readonly LayersFault[] => {
  const names = layers.map(({ name }) => name);
  return [
    ...mapValuesToRepeated(names).map((layer): LayersFault => ({
      kind: "layer-named-twice",
      layer,
    })),
    ...mapValuesToRepeated(layers.flatMap(({ folders }) => folders)).map((folder): LayersFault => ({
      kind: "layer-folder-listed-twice",
      folder,
    })),
    ...layers.flatMap((layer, index) =>
      mapLayerToReachFaults({ layer, earlier: names.slice(0, index) }),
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
  .min(1)
  .transform((layers): readonly Layer[] =>
    layers.map((layer, index) =>
      mapLayerWireToLayer({
        layer,
        earlier: layers.slice(0, index).map(({ name }) => name),
      }),
    ),
  );

const mapReachesToWireForm = (request: {
  readonly reaches: readonly string[];
  readonly earlier: readonly string[];
}): "implied" | "written" =>
  request.reaches.length === request.earlier.length &&
  request.earlier.every((name) => request.reaches.includes(name))
    ? "implied"
    : "written";

export const mapLayersToWire = (layers: readonly Layer[]): readonly DeclaredLayer[] =>
  layers.map(({ name, role, folders, reaches }, index) => {
    const earlier = layers.slice(0, index).map((layer) => layer.name);
    return mapReachesToWireForm({ reaches, earlier }) === "implied"
      ? { name, role, folders }
      : { name, role, folders, reaches };
  });

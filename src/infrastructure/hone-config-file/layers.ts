import { z } from "zod";

import type { TextForm } from "../../domain/report/field-refused.ts";
import { type DeclaredLayer, LAYER_ROLES, type Layer } from "../../domain/settings/conventions.ts";
import {
  type HolderFaultKinds,
  mapListedHoldersToFaults,
} from "../../domain/settings/listed-holders.ts";
import type { LayersFault } from "../../domain/settings/settings-fault.ts";
import { literalRepoPathSchema } from "../hone-records-folder/repo-path.ts";

const LAYER_NAME = /^[\w-]+$/;

const layerWireSchema = z.strictObject({
  name: z.stringFormat<TextForm>("layer-name", LAYER_NAME),
  role: z.enum(LAYER_ROLES),
  folders: z.array(literalRepoPathSchema).min(1),
  reaches: z.array(z.string()).optional(),
});

type LayerWire = z.infer<typeof layerWireSchema>;

const LAYER_FAULT_KINDS: HolderFaultKinds<LayersFault> = {
  namedTwice: (layer) => ({ kind: "layer-named-twice", layer }),
  folderListedTwice: (folder) => ({ kind: "layer-folder-listed-twice", folder }),
  laterReached: ({ holder, reached }) => ({ kind: "later-layer-reached", layer: holder, reached }),
  reachedTwice: ({ holder, reached }) => ({ kind: "layer-reached-twice", layer: holder, reached }),
};

export const mapLayersToFaults = (layers: readonly Layer[]): readonly LayersFault[] =>
  mapListedHoldersToFaults({ holders: layers, kinds: LAYER_FAULT_KINDS });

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

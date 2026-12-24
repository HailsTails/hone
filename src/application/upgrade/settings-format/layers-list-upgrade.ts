import { mapLayerFoldersToLayers } from "../../../domain/records/upgrade/layers-mapping.ts";
import type { Result } from "../../../domain/result.ts";
import type { SettingsFileFault } from "../../../domain/settings/settings-file.ts";
import type { SettingsFileFormat } from "../../ports/settings/settings-file-format.ts";

export type LayersListUpgrade =
  | { readonly kind: "unchanged" }
  | { readonly kind: "rewritten"; readonly text: string };

export const runLayersListUpgrade = (request: {
  readonly document: unknown;
  readonly layoutText: string;
  readonly settingsFormat: Pick<
    SettingsFileFormat,
    "fileOf" | "mapDocumentToText" | "readLayersObjectForm" | "mapLayersToDocument"
  >;
}): Result<LayersListUpgrade, SettingsFileFault> => {
  const { settingsFormat } = request;
  const reading = settingsFormat.readLayersObjectForm({ document: request.document });
  if (reading.kind === "not-object-form") return { outcome: "ok", value: { kind: "unchanged" } };
  if (reading.kind === "malformed")
    return { outcome: "failed", error: { kind: "malformed", detail: reading.detail } };
  const document = settingsFormat.mapLayersToDocument({
    document: request.document,
    layers: mapLayerFoldersToLayers(reading.layers),
  });
  const file = settingsFormat.fileOf({ document });
  return file.outcome === "failed"
    ? file
    : {
        outcome: "ok",
        value: {
          kind: "rewritten",
          text: settingsFormat.mapDocumentToText({ document, layoutText: request.layoutText }),
        },
      };
};

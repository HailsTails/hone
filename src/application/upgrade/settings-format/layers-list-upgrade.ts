import { mapLayerFoldersToLayers } from "../../../domain/records/upgrade/layers-mapping.ts";
import type { Result } from "../../../domain/result.ts";
import type { SettingsFileFault } from "../../../domain/settings/settings-file.ts";
import type { SettingsFileFormat } from "../../ports/settings/settings-file-format.ts";
import type { LayersObjectFormPort } from "../../ports/upgrade/layers-object-form.ts";

export type LayersListUpgrade =
  | { readonly kind: "unchanged" }
  | { readonly kind: "rewritten"; readonly text: string };

export const runLayersListUpgrade = (request: {
  readonly document: unknown;
  readonly objectForm: LayersObjectFormPort;
  readonly settingsFormat: SettingsFileFormat;
}): Result<LayersListUpgrade, SettingsFileFault> => {
  const reading = request.objectForm.read(request.document);
  if (reading.kind === "not-object-form") return { outcome: "ok", value: { kind: "unchanged" } };
  if (reading.kind === "malformed")
    return { outcome: "failed", error: { kind: "malformed", detail: reading.detail } };
  const document = request.objectForm.write({
    document: reading.document,
    layers: mapLayerFoldersToLayers(reading.layers),
  });
  const file = request.settingsFormat.fileOf({ document });
  return file.outcome === "failed"
    ? file
    : {
        outcome: "ok",
        value: { kind: "rewritten", text: request.settingsFormat.textOf({ settings: file.value }) },
      };
};

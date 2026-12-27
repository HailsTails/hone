import {
  type LayersObjectForm,
  mapLayerFoldersToLayers,
} from "../../../domain/records/upgrade/layers-mapping.ts";
import type { Result } from "../../../domain/result.ts";
import type { RewrittenSetting } from "../../../domain/settings/conventions.ts";
import type { SettingsFileFault } from "../../../domain/settings/settings-file.ts";
import type { SettingsFileFormat } from "../../ports/settings/settings-file-format.ts";

export type SettingsFormUpgrade =
  | { readonly kind: "unchanged" }
  | {
      readonly kind: "rewritten";
      readonly settings: readonly RewrittenSetting[];
      readonly text: string;
    };

type SettingsFormRequest = {
  readonly document: unknown;
  readonly layoutText: string;
  readonly settingsFormat: Omit<SettingsFileFormat, "mapSettingsToDocument">;
};

type LayersRewrite = {
  readonly document: unknown;
  readonly rewritten: readonly Extract<RewrittenSetting, "layers">[];
};

const createLayersRewrite = (
  request: SettingsFormRequest & { readonly layers: LayersObjectForm },
): LayersRewrite => ({
  document: request.settingsFormat.mapLayersToDocument({
    document: request.document,
    layers: mapLayerFoldersToLayers(request.layers),
  }),
  rewritten: ["layers"],
});

const mapDocumentToListedLayers = (
  request: SettingsFormRequest,
): Result<LayersRewrite, SettingsFileFault> => {
  const reading = request.settingsFormat.readLayersObjectForm({ document: request.document });
  switch (reading.kind) {
    case "not-object-form":
      return { outcome: "ok", value: { document: request.document, rewritten: [] } };
    case "malformed":
      return { outcome: "failed", error: { kind: "malformed", faults: reading.fields } };
    case "object-form":
      return { outcome: "ok", value: createLayersRewrite({ ...request, layers: reading.layers }) };
  }
};

export const runSettingsFormUpgrade = (
  request: SettingsFormRequest,
): Result<SettingsFormUpgrade, SettingsFileFault> => {
  const { layoutText, settingsFormat } = request;
  const layers = mapDocumentToListedLayers(request);
  if (layers.outcome === "failed") return layers;
  const forms = settingsFormat.mapEarlierFormsToDocument({ document: layers.value.document });
  const settings = [...layers.value.rewritten, ...forms.rewritten];
  if (settings.length === 0) return { outcome: "ok", value: { kind: "unchanged" } };
  const file = settingsFormat.fileOf({ document: layers.value.document });
  return file.outcome === "failed"
    ? file
    : {
        outcome: "ok",
        value: {
          kind: "rewritten",
          settings,
          text: settingsFormat.mapDocumentToText({ document: forms.document, layoutText }),
        },
      };
};

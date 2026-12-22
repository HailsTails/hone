import { LAYER_ROLES } from "../../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import { mapLayersToReach } from "../../../../../domain/settings/layers.ts";
import {
  createLayeredImportCheck,
  type LayeredImport,
} from "../../runner/pieces/layered-import-check.ts";

const mapImportToWrongTarget = (sight: LayeredImport): string | undefined => {
  if (sight.targetLayer === undefined) {
    return sight.files.has(sight.target) &&
      mapFileToGeneratedFiles({ generated: sight.generated, file: sight.target }) === undefined
      ? "a file in no layer"
      : undefined;
  }
  return mapLayersToReach({ importer: sight.layer, target: sight.targetLayer }) === "reached"
    ? undefined
    : `${sight.targetLayer.name}, which it does not reach`;
};

export const check = createLayeredImportCheck({
  judgedRoles: new Set(LAYER_ROLES),
  judgedFiles: "every file",
  found: mapImportToWrongTarget,
});

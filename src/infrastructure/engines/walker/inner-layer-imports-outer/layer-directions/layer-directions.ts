import { LAYER_ROLES, type Layer } from "../../../../../domain/settings/conventions.ts";
import { mapHoldersToReach } from "../../../../../domain/settings/folder-holders.ts";
import { mapFileToGeneratedFiles } from "../../../../../domain/settings/generated.ts";
import {
  createLayerRoleJudge,
  createListedHolderImportCheck,
  type ListedHolderImport,
  readDeclaredLayers,
} from "../../runner/pieces/listed-holder-import-check.ts";

const mapImportToWrongTarget = (sight: ListedHolderImport<Layer>): string | undefined => {
  if (sight.targetHolder === undefined) {
    return sight.files.has(sight.target) &&
      mapFileToGeneratedFiles({ generated: sight.generated, file: sight.target }) === undefined
      ? "a file in no layer"
      : undefined;
  }
  return mapHoldersToReach({ importer: sight.holder, target: sight.targetHolder }) === "reached"
    ? undefined
    : `${sight.targetHolder.name}, which it does not reach`;
};

export const check = createListedHolderImportCheck({
  readHolders: readDeclaredLayers,
  judgeHolder: createLayerRoleJudge(new Set(LAYER_ROLES)),
  judgedFiles: "every file",
  found: mapImportToWrongTarget,
});

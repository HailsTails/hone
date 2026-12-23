import type { Layer, LayerRole } from "../../../../../domain/settings/conventions.ts";
import { mapHoldersToReach } from "../../../../../domain/settings/folder-holders.ts";
import { mapNodeToImportedNames } from "../../runner/import-specifier-sites.ts";
import {
  createLayerRoleJudge,
  createListedHolderImportCheck,
  type ListedHolderImport,
  readDeclaredLayers,
} from "../../runner/pieces/listed-holder-import-check.ts";

const JUDGED_ROLES: ReadonlySet<LayerRole> = new Set(["domain", "application"]);

const mapImportToAdapterTypes = (sight: ListedHolderImport<Layer>): string | undefined => {
  const adapters = sight.targetHolder;
  if (adapters === undefined || adapters.role !== "adapters") return undefined;
  if (mapHoldersToReach({ importer: sight.holder, target: adapters }) === "unreached") {
    return undefined;
  }
  const names = mapNodeToImportedNames({
    syntaxApi: sight.syntaxApi,
    node: sight.node,
    form: "type",
  });
  return names.length === 0 ? undefined : `types ${names.join(", ")} from ${adapters.name}`;
};

export const check = createListedHolderImportCheck({
  readHolders: readDeclaredLayers,
  judgeHolder: createLayerRoleJudge(JUDGED_ROLES),
  judgedFiles: "source files",
  found: mapImportToAdapterTypes,
});

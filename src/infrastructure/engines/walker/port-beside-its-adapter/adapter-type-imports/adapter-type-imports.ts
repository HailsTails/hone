import type { LayerRole } from "../../../../../domain/settings/conventions.ts";
import { mapLayersToReach } from "../../../../../domain/settings/layers.ts";
import { mapNodeToImportedNames } from "../../runner/import-specifier-sites.ts";
import {
  createLayeredImportCheck,
  type LayeredImport,
} from "../../runner/pieces/layered-import-check.ts";

const JUDGED_ROLES: ReadonlySet<LayerRole> = new Set(["domain", "application"]);

const mapImportToAdapterTypes = (sight: LayeredImport): string | undefined => {
  const adapters = sight.targetLayer;
  if (adapters === undefined || adapters.role !== "adapters") return undefined;
  if (mapLayersToReach({ importer: sight.layer, target: adapters }) === "unreached") {
    return undefined;
  }
  const names = mapNodeToImportedNames({
    syntaxApi: sight.syntaxApi,
    node: sight.node,
    form: "type",
  });
  return names.length === 0 ? undefined : `types ${names.join(", ")} from ${adapters.name}`;
};

export const check = createLayeredImportCheck({
  judgedRoles: JUDGED_ROLES,
  judgedFiles: "source files",
  found: mapImportToAdapterTypes,
});

import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { ImportForm } from "../../../../domain/runner/written-import-types.ts";
import type { Layer, LayerRole } from "../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../domain/settings/generated.ts";
import { mapLayersToReach } from "../../../../domain/settings/layers.ts";
import type { TestFiles } from "../../../../domain/settings/test-files.ts";
import { mapFileToRole } from "../../protocol/check-scope/source-scope.ts";
import { type LayerReading, mapFileToLayeredScript, mapImportToTarget } from "./layered-imports.ts";

const JUDGED_ROLES: ReadonlySet<LayerRole> = new Set(["domain", "application"]);

export const mapFileToJudgedLayer = (
  request: Pick<LayerReading, "layers" | "generated"> & {
    readonly file: RepoPath;
    readonly testFiles: TestFiles;
  },
): Layer | undefined => {
  const layer = mapFileToLayeredScript(request);
  return layer === undefined || !JUDGED_ROLES.has(layer.role) || mapFileToRole(request) === "test"
    ? undefined
    : layer;
};

export const mapImportToAdapters = (
  request: LayerReading & {
    readonly file: RepoPath;
    readonly layer: Layer;
    readonly specifier: string;
    readonly form: ImportForm["form"];
  },
): Layer | undefined => {
  const imported = mapImportToTarget({ ...request, reach: "declared" });
  const adapters = imported?.targetLayer;
  if (
    imported === undefined ||
    adapters === undefined ||
    adapters.role !== "adapters" ||
    mapFileToGeneratedFiles({ generated: request.generated, file: imported.target }) !== undefined
  ) {
    return undefined;
  }
  return mapLayersToReach({ importer: request.layer, target: adapters }) === "reached"
    ? adapters
    : undefined;
};

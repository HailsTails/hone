import { mapImportToRepoPath } from "../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { ImportForm } from "../../../../domain/runner/written-import-types.ts";
import type { GeneratedFiles, Layer } from "../../../../domain/settings/conventions.ts";
import { mapFileToGeneratedFiles } from "../../../../domain/settings/generated.ts";
import { mapFileToLayer } from "../../../../domain/settings/layers.ts";
import {
  createImportReach,
  type DeclaredTargets,
  type TargetReach,
} from "./declared-import-reach.ts";
import { mapFileToScriptEligibility } from "./pieces/source-scope.ts";

export type LayerReading = {
  readonly layers: readonly Layer[];
  readonly generated: readonly GeneratedFiles[];
  readonly files: ReadonlySet<string>;
  readonly declaredTargets: DeclaredTargets;
};

export type ImportTarget = { readonly target: RepoPath; readonly targetLayer: Layer | undefined };

export const mapFileToLayeredScript = (request: {
  readonly layers: readonly Layer[];
  readonly generated: readonly GeneratedFiles[];
  readonly file: RepoPath;
}): Layer | undefined => {
  const layer = mapFileToLayer(request);
  return layer === undefined ||
    mapFileToScriptEligibility(request) === "skipped" ||
    mapFileToGeneratedFiles(request) !== undefined
    ? undefined
    : layer;
};

const mapFileToHolding = (request: LayerReading & { readonly file: RepoPath }): "held" | "unheld" =>
  mapFileToLayer(request) === undefined && mapFileToGeneratedFiles(request) === undefined
    ? "unheld"
    : "held";

export const mapImportToTarget = (
  request: LayerReading & {
    readonly file: RepoPath;
    readonly specifier: string;
    readonly form: ImportForm["form"];
    readonly reach: TargetReach;
  },
): ImportTarget | undefined => {
  const target = mapImportToRepoPath({
    importer: request.file,
    specifier: request.specifier,
    files: request.files,
    reach: createImportReach({
      ...request,
      mapFileToHolding: ({ file }) => mapFileToHolding({ ...request, file }),
    }),
  });
  return target === undefined
    ? undefined
    : { target, targetLayer: mapFileToLayer({ layers: request.layers, file: target }) };
};

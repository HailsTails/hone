import type { RepoPath } from "../repository/repo-path-types.ts";
import { mapFileToDeepestFolder } from "../repository/repository-folder.ts";
import type { Layer } from "./conventions.ts";

export const mapFileToLayer = (request: {
  readonly layers: readonly Layer[];
  readonly file: RepoPath;
}): Layer | undefined => {
  const deepest = mapFileToDeepestFolder({
    folders: request.layers.flatMap(({ folders }) => folders),
    file: request.file,
  });
  return request.layers.find(({ folders }) => folders.some((folder) => folder === deepest));
};

export type LayerReach = "reached" | "unreached";

export const mapLayersToReach = (request: {
  readonly importer: Layer;
  readonly target: Layer;
}): LayerReach =>
  request.target.name === request.importer.name ||
  request.importer.reaches.includes(request.target.name)
    ? "reached"
    : "unreached";

import type { RepoPath } from "../repository/repo-path-types.ts";
import type { Layer } from "./conventions.ts";

type PlacedFolder = { readonly layer: Layer; readonly depth: number };

const mapFolderToDepth = (folder: RepoPath): number => folder.split("/").length;

export const mapFileToLayer = (request: {
  readonly layers: readonly Layer[];
  readonly file: RepoPath;
}): Layer | undefined =>
  request.layers
    .flatMap((layer): readonly PlacedFolder[] =>
      layer.folders
        .filter((folder) => request.file.startsWith(`${folder}/`))
        .map((folder) => ({ layer, depth: mapFolderToDepth(folder) })),
    )
    .reduce<PlacedFolder | undefined>(
      (deepest, placed) =>
        deepest === undefined || placed.depth > deepest.depth ? placed : deepest,
      undefined,
    )?.layer;

export type LayerReach = "reached" | "unreached";

export const mapLayersToReach = (request: {
  readonly importer: Layer;
  readonly target: Layer;
}): LayerReach =>
  request.target.name === request.importer.name ||
  request.importer.reaches.includes(request.target.name)
    ? "reached"
    : "unreached";

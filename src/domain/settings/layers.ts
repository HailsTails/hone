import type { RepoPath } from "../repository/repo-path-types.ts";
import type { Context, Layer } from "./conventions.ts";

type FolderHolder = { readonly folders: readonly RepoPath[] };

type PlacedFolder<Holder> = { readonly holder: Holder; readonly depth: number };

const mapFolderToDepth = (folder: RepoPath): number => folder.split("/").length;

const mapFileToDeepestHolder = <Holder extends FolderHolder>(request: {
  readonly holders: readonly Holder[];
  readonly file: RepoPath;
}): Holder | undefined =>
  request.holders
    .flatMap((holder): readonly PlacedFolder<Holder>[] =>
      holder.folders
        .filter((folder) => request.file.startsWith(`${folder}/`))
        .map((folder) => ({ holder, depth: mapFolderToDepth(folder) })),
    )
    .reduce<PlacedFolder<Holder> | undefined>(
      (deepest, placed) =>
        deepest === undefined || placed.depth > deepest.depth ? placed : deepest,
      undefined,
    )?.holder;

export const mapFileToLayer = (request: {
  readonly layers: readonly Layer[];
  readonly file: RepoPath;
}): Layer | undefined => mapFileToDeepestHolder({ holders: request.layers, file: request.file });

export const mapFileToContext = (request: {
  readonly contexts: readonly Context[];
  readonly file: RepoPath;
}): Context | undefined =>
  mapFileToDeepestHolder({ holders: request.contexts, file: request.file });

export type LayerReach = "reached" | "unreached";

export const mapLayersToReach = (request: {
  readonly importer: Layer;
  readonly target: Layer;
}): LayerReach =>
  request.target.name === request.importer.name ||
  request.importer.reaches.includes(request.target.name)
    ? "reached"
    : "unreached";

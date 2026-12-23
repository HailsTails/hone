import type { RepoPath } from "../repository/repo-path-types.ts";

export type FolderHolder = { readonly folders: readonly RepoPath[] };

type PlacedFolder<Holder> = { readonly holder: Holder; readonly depth: number };

const mapFolderToDepth = (folder: RepoPath): number => folder.split("/").length;

export const mapFileToDeepestHolder = <Holder extends FolderHolder>(request: {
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

export type HolderReach = "reached" | "unreached";

type ReachingHolder = { readonly name: string; readonly reaches: readonly string[] };

export const mapHoldersToReach = (request: {
  readonly importer: ReachingHolder;
  readonly target: ReachingHolder;
}): HolderReach =>
  request.target.name === request.importer.name ||
  request.importer.reaches.includes(request.target.name)
    ? "reached"
    : "unreached";

import { mapRepoPathToPlace } from "../repository/installed-place.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import { mapSpecifierToPackageListing } from "./package-listing.ts";

export type ModuleOrigin = "own" | "outside";

const mapAliasTargetToOrigin = (target: RepoPath | undefined): ModuleOrigin =>
  target === undefined || mapRepoPathToPlace(target) === "installed" ? "outside" : "own";

export const mapSpecifierToModuleOrigin = (request: {
  readonly specifier: string;
  readonly ownPackageNames: readonly string[];
  readonly readAliasTarget: () => RepoPath | undefined;
}): ModuleOrigin => {
  const { specifier, ownPackageNames } = request;
  if (specifier.startsWith(".") || specifier.startsWith("#")) return "own";
  return mapSpecifierToPackageListing({ specifier, packageNames: ownPackageNames }) === "listed"
    ? "own"
    : mapAliasTargetToOrigin(request.readAliasTarget());
};

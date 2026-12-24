import type { RepoPath } from "../repository/repo-path-types.ts";
import { mapSpecifierToPackageListing } from "./package-listing.ts";

export type ModuleOrigin = "own" | "outside";

const INSTALLED_PACKAGES_FOLDER = "node_modules";

const mapAliasTargetToOrigin = (target: RepoPath | undefined): ModuleOrigin =>
  target === undefined || target.split("/").includes(INSTALLED_PACKAGES_FOLDER) ? "outside" : "own";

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

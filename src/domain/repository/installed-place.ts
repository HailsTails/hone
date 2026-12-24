import type { RepoPath } from "./repo-path-types.ts";

export type RepoPlace = "installed" | "repository";

const INSTALLED_PACKAGES_FOLDER = "node_modules";

export const mapRepoPathToPlace = (file: RepoPath): RepoPlace =>
  file.split("/").includes(INSTALLED_PACKAGES_FOLDER) ? "installed" : "repository";

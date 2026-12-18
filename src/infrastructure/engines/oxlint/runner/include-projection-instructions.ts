import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { ScopeOverriding } from "./projection/observe.ts";

const mapOverridingToText = (overriding: ScopeOverriding | undefined): string =>
  overriding === undefined
    ? ""
    : `an override loaded by ${overriding.config} sets ${overriding.override.rules.join(", ")} for ${overriding.override.files.join(", ")} after the projection; `;

export const createIncludeProjectionInstructions = (request: {
  readonly file: RepoPath;
  readonly overriding: ScopeOverriding | undefined;
}): string => {
  const separator = request.file.lastIndexOf("/");
  const location =
    separator === -1 ? "for the files under check" : `in ${request.file.slice(0, separator)}`;
  return `${mapOverridingToText(request.overriding)}extend ./${request.file.slice(separator + 1)} from the Oxlint configuration ${location}, after any configuration that changes the selected rules`;
};

import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";

export type OxlintOverriding = {
  readonly config: RepoPath;
  readonly files: readonly string[];
  readonly rules: readonly string[];
};

const mapOverridingToText = (overriding: OxlintOverriding | undefined): string =>
  overriding === undefined
    ? ""
    : `${overriding.config} sets ${overriding.rules.join(", ")} for ${overriding.files.join(", ")} after the projection; `;

export const createIncludeProjectionInstructions = (request: {
  readonly file: RepoPath;
  readonly overriding: OxlintOverriding | undefined;
}): string => {
  const separator = request.file.lastIndexOf("/");
  const location =
    separator === -1 ? "for the files under check" : `in ${request.file.slice(0, separator)}`;
  return `${mapOverridingToText(request.overriding)}extend ./${request.file.slice(separator + 1)} from the Oxlint configuration ${location}, after any configuration that changes the selected rules`;
};

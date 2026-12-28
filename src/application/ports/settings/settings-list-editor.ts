import type { UnmatchedFixture } from "../../../domain/repository/fixture-files.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";

export type SettingsListRemovals = {
  readonly exclude: readonly RepoPath[];
  readonly fixtures: readonly UnmatchedFixture[];
};

export type SettingsListEditor = {
  readonly remove: (request: {
    readonly text: string;
    readonly removals: SettingsListRemovals;
  }) => string;
};

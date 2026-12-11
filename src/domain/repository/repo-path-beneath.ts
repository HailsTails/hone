import type { NamedFolderKind } from "../records/hone-records/named-folder-kind.ts";
import type { RuleSetName } from "../rule-set/identifier-types.ts";
import type { RepoPath } from "./repo-path-types.ts";

export const createRepoPathBeneath = (request: {
  readonly parent: RepoPath;
  readonly segment: RuleSetName | NamedFolderKind;
}): RepoPath => `${request.parent}/${request.segment}` as RepoPath;

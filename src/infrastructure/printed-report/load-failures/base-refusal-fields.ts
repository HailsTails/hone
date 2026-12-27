import type { BaseRefusal } from "../../../domain/repository/base-refusal.ts";
import { mapRemoteToDefaultBranch } from "../../../domain/repository/base-request.ts";
import { TARGET_OPTION } from "../../command-line/arguments/command-line.ts";
import { mapGitFaultToReasonText } from "../git-fault-text.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const SHALLOW_CLONE_NEEDS_HISTORY =
  "shares no history with HEAD in this clone; a shallow clone needs more history, such as from git fetch --unshallow";

const BASE_REFUSAL_FIELDS: FailureFieldsTable<BaseRefusal, object> = {
  "target-unreadable": ({ failure }) => [
    failure.kind,
    failure.target,
    "is not a commit in this clone; fetch it",
  ],
  "target-without-merge-base": ({ failure }) => [
    failure.kind,
    failure.target,
    SHALLOW_CLONE_NEEDS_HISTORY,
  ],
  "target-git-failed": ({ failure }) => [
    failure.kind,
    failure.target,
    `git could not find its branch point with HEAD ${mapGitFaultToReasonText(failure.failure)}`,
  ],
  "default-branch-unreadable": ({ failure }) => [
    failure.kind,
    mapRemoteToDefaultBranch(failure),
    `is not a commit in this clone; fetch ${failure.remote} and run git remote set-head ${failure.remote} --auto, then push again`,
  ],
  "default-branch-without-merge-base": ({ failure }) => [
    failure.kind,
    mapRemoteToDefaultBranch(failure),
    `shares no history with HEAD in this clone; in a shallow clone, run git fetch --unshallow ${failure.remote}, then push again`,
  ],
  "default-branch-git-failed": ({ failure }) => [
    failure.kind,
    mapRemoteToDefaultBranch(failure),
    `git could not find its branch point with HEAD ${mapGitFaultToReasonText(failure.failure)}`,
  ],
  "base-revision-outside-history": ({ failure }) => [
    failure.kind,
    failure.revision,
    `is not in this branch's history; give ${TARGET_OPTION.name} ${failure.revision} to measure from where this branch leaves it`,
  ],
  "revision-without-merge-base": ({ failure }) => [
    failure.kind,
    failure.revision,
    SHALLOW_CLONE_NEEDS_HISTORY,
  ],
};

export const mapBaseRefusalToFields = (request: {
  readonly failure: BaseRefusal;
}): readonly string[] => mapFailureToFields({ table: BASE_REFUSAL_FIELDS, wording: request });

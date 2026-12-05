import type { BaseRefusal } from "../../../domain/repository/base-refusal.ts";
import { mapRemoteToDefaultBranch } from "../../../domain/repository/base-request.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import { BASE_REVISION_OPTION, TARGET_OPTION } from "../../command-line/arguments/command-line.ts";
import { quoted } from "../printed-text.ts";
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
    `git could not find its branch point with HEAD and said ${quoted({ text: failure.gitMessage })}`,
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
    `git could not find its branch point with HEAD and said ${quoted({ text: failure.gitMessage })}`,
  ],
  "landing-outside-history": ({ failure }) => [
    failure.kind,
    failure.revision,
    `is not in HEAD's history, so no-new-findings cannot hold debt to its count there; give ${TARGET_OPTION.name} the branch this change lands on instead of ${BASE_REVISION_OPTION.name}`,
  ],
  "revision-without-merge-base": ({ failure }) => [
    failure.kind,
    failure.revision,
    SHALLOW_CLONE_NEEDS_HISTORY,
  ],
  "base-required": ({ failure }) => [
    failure.kind,
    `give ${BASE_REVISION_OPTION.name} or ${TARGET_OPTION.name}, or set target in ${SETTINGS_FILE_NAME}`,
  ],
};

export const mapBaseRefusalToFields = (request: {
  readonly failure: BaseRefusal;
}): readonly string[] => mapFailureToFields({ table: BASE_REFUSAL_FIELDS, wording: request });

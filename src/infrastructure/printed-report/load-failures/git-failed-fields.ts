import type { GitFailedDetail } from "../../../domain/repository/repository-failure.ts";
import { mapGitFaultToText } from "../git-fault-text.ts";
import { quoted } from "../printed-text.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const GIT_FAILED_FIELDS: FailureFieldsTable<GitFailedDetail, unknown> = {
  "git-failed": ({ failure }) => [`${failure.command}: ${mapGitFaultToText(failure)}`],
  "pushed-refs-unreadable": () => [
    "Cannot read Git's pre-push input. Run this check from the Git pre-push hook.",
  ],
  "pushed-ref-not-checked-out": ({ failure }) => [
    `Cannot check the pushed ref ${failure.ref} from the current HEAD. Check out the commit being pushed and run the push again.`,
  ],
  "tracked-file-assumed-unchanged": ({ failure }) => [
    `Git marks ${quoted({ text: failure.file })} assume-unchanged. Push from a checkout where Git checks this tracked file.`,
  ],
  "tracked-file-skipped": ({ failure }) => [
    `Git marks ${quoted({ text: failure.file })} skip-worktree. Push from a checkout where Git checks this tracked file.`,
  ],
  "tracked-name-unheld": ({ failure }) => [
    `Git tracks ${quoted({ text: failure.name })}, a name Hone can't hold as a repository path. Rename the file, or exclude a folder that holds it.`,
  ],
  "tracked-files-changed": () => [
    "Tracked files differ from the pushed commit. Commit or stash the tracked changes, then push again.",
  ],
};

export const mapGitFailedDetailToFields = (request: {
  readonly detail: GitFailedDetail;
}): readonly string[] =>
  mapFailureToFields({ table: GIT_FAILED_FIELDS, wording: { failure: request.detail } });

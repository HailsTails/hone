import type { RepositoryFailure } from "../../../domain/repository/repository-failure.ts";
import { mapConfigRootUntrackedToFields } from "./config-root-untracked-fields.ts";
import { mapConventionFolderUntrackedToFields } from "./convention-folder-untracked-fields.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapGitFailedDetailToFields } from "./git-failed-fields.ts";

const REPOSITORY_FAILURE_FIELDS: FailureFieldsTable<RepositoryFailure> = {
  "git-failed": ({ failure }) => [failure.kind, ...mapGitFailedDetailToFields(failure)],
  "config-root-untracked": ({ failure }) => [
    failure.kind,
    ...mapConfigRootUntrackedToFields(failure),
  ],
  "convention-folder-untracked": ({ failure }) => [
    failure.kind,
    ...mapConventionFolderUntrackedToFields(failure),
  ],
};

export const mapRepositoryFailureToFields = (request: {
  readonly failure: RepositoryFailure;
}): readonly string[] => mapFailureToFields({ table: REPOSITORY_FAILURE_FIELDS, wording: request });

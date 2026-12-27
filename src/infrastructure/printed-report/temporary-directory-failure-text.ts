import type { TemporaryDirectoryFailure } from "../../application/ports/file-system/temporary-directory-failure.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "./load-failures/failure-fields-table.ts";

const TEMPORARY_DIRECTORY_FAILURE_FIELDS: FailureFieldsTable<TemporaryDirectoryFailure, unknown> = {
  "inside-repository": () => [
    "The system temporary directory must be outside the checked repository",
  ],
  "path-not-absolute": ({ failure }) => [`${failure.path} is not a usable absolute path`],
  unremoved: ({ failure }) => [`${failure.path} could not be removed: ${failure.detail}`],
  "use-threw": ({ failure }) => [failure.text],
  "parser-text": ({ failure }) => [failure.text],
};

export const mapTemporaryDirectoryFailureToText = (request: {
  readonly failure: TemporaryDirectoryFailure;
}): string =>
  mapFailureToFields({
    table: TEMPORARY_DIRECTORY_FAILURE_FIELDS,
    wording: { failure: request.failure },
  }).join(" ");

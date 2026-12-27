import type { InstallRootCause } from "../../../domain/report/install-root-cause.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const INSTALL_ROOT_CAUSE_FIELDS: FailureFieldsTable<InstallRootCause, unknown> = {
  "entry-unresolved": ({ failure }) => [failure.detail],
  "root-not-absolute": ({ failure }) => [
    `the install root, ${failure.foldersAbove} folders above the entry file's own folder, is not an absolute path`,
  ],
};

export const mapInstallRootCauseToText = (request: { readonly cause: InstallRootCause }): string =>
  mapFailureToFields({
    table: INSTALL_ROOT_CAUSE_FIELDS,
    wording: { failure: request.cause },
  }).join(" ");

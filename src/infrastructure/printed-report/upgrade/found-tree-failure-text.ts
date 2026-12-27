import type { FoundTreeFailure } from "../../../domain/repository/upgrade/found-tree-failure.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../load-failures/failure-fields-table.ts";
import { quoted } from "../printed-text.ts";
import { mapUpgradeLoadFailureToDetail } from "./upgrade-load-failure-text.ts";

const FOUND_TREE_FAILURE_FIELDS: FailureFieldsTable<FoundTreeFailure> = {
  "found-tree-file-unreadable": ({ failure }) => [
    failure.file,
    "could not be read before the upgrade:",
    quoted({ text: failure.detail }),
  ],
  "found-tree-records-unreadable": ({ failure }) => [
    "the records could not be read before the upgrade:",
    quoted({ text: mapUpgradeLoadFailureToDetail(failure) }),
  ],
};

export const mapFoundTreeFailureToText = (request: {
  readonly failure: FoundTreeFailure;
}): string => mapFailureToFields({ table: FOUND_TREE_FAILURE_FIELDS, wording: request }).join(" ");

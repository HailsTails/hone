import type { FoundTreeFailure } from "../../domain/repository/found-tree-failure.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "./load-failures/failure-fields-table.ts";
import { mapLoadFailureToDetail } from "./load-failures/load-failure-text.ts";
import { quoted } from "./printed-text.ts";

const FOUND_TREE_FAILURE_FIELDS: FailureFieldsTable<FoundTreeFailure, unknown> = {
  "found-tree-file-unreadable": ({ failure }) => [
    failure.file,
    "could not be read before the upgrade:",
    quoted({ text: failure.detail.text }),
  ],
  "found-tree-records-unreadable": ({ failure }) => [
    "the records could not be read before the upgrade:",
    quoted({ text: mapLoadFailureToDetail(failure) }),
  ],
};

export const mapFoundTreeFailureToText = (request: {
  readonly failure: FoundTreeFailure;
}): string => mapFailureToFields({ table: FOUND_TREE_FAILURE_FIELDS, wording: request }).join(" ");

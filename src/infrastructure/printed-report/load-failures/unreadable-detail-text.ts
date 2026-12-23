import type { UnreadableDetail } from "../../../domain/report/unreadable-detail.ts";
import { type FailureFieldsTable, mapFailureToText } from "./failure-fields-table.ts";

const UNREADABLE_DETAIL_TEXT: FailureFieldsTable<UnreadableDetail, unknown> = {
  "parser-text": ({ failure }) => [failure.text],
  "path-not-absolute": () => ["is not an absolute path"],
  "symptom-catalogue-missing": () => ["the install holds no symptom catalogue"],
};

export const mapUnreadableDetailToText = (request: { readonly detail: UnreadableDetail }): string =>
  mapFailureToText({ table: UNREADABLE_DETAIL_TEXT, wording: { failure: request.detail } });

import type { ContentFileFailure } from "../../../domain/content-files/content-file-failure.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapMalformedDetailToText } from "./malformed-detail-text.ts";
import { mapUpgradeWordingToCommand, type UpgradeWording } from "./upgrade-wording.ts";

const mapPathAndDetailToFields = (request: {
  readonly failure: { readonly kind: string; readonly path: string; readonly detail: string };
}): readonly string[] => [request.failure.kind, request.failure.path, request.failure.detail];

const CONTENT_FILE_FAILURE_FIELDS: FailureFieldsTable<ContentFileFailure, UpgradeWording> = {
  "file-unreadable": mapPathAndDetailToFields,
  "file-malformed": ({ failure }) => [
    failure.kind,
    failure.path,
    mapMalformedDetailToText(failure),
  ],
  "file-unwritable": mapPathAndDetailToFields,
  "symptom-catalogue-absent": ({ failure }) => [
    "file-unreadable",
    failure.path,
    "the install holds no symptom catalogue",
  ],
  "unsupported-version": ({ failure }) => [
    failure.kind,
    failure.path,
    String(JSON.stringify(failure.found)),
  ],
  "item-facts-in-page": (request) => [
    request.failure.kind,
    `${request.failure.path}:`,
    `this item holds its facts in a fenced json block, the layout before 3.0; run ${mapUpgradeWordingToCommand(request)}, which moves them into a .json file beside the page, and commit what it writes`,
  ],
};

export const mapContentFileFailureToFields = (
  request: UpgradeWording & { readonly failure: ContentFileFailure },
): readonly string[] =>
  mapFailureToFields({ table: CONTENT_FILE_FAILURE_FIELDS, wording: request });

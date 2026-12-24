import type {
  CatalogueFailure,
  CatalogueNotRead,
} from "../../../domain/language-layer/catalogue-failure.ts";
import type { CatalogueReadFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import { mapSymptomUnheldToText } from "../symptoms/symptom-lines.ts";
import { mapContentFileFailureToFields } from "./content-file-failure-fields.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { mapRuleSetsFailureToFields } from "./rule-sets-failure-fields.ts";
import type { UpgradeWording } from "./upgrade-wording.ts";

const mapCatalogueNotReadToFields = (
  request: UpgradeWording & { readonly failure: CatalogueNotRead },
): readonly string[] => {
  const { failure } = request;
  switch (failure.reason.reason) {
    case "absent":
      return [
        failure.kind,
        `${failure.path}:`,
        `the symptom catalogue is missing from this install; reinstall ${TOOL_IDENTITY.packageName}`,
      ];
    case "unreadable":
      return [
        failure.kind,
        failure.path,
        ...mapCatalogueReadFailureToFields({ ...request, failure: failure.reason.failure }),
      ];
  }
};

const mapCatalogueReadFailureToFields = (
  request: UpgradeWording & { readonly failure: CatalogueReadFailure },
): readonly string[] => {
  const { failure, upgradeCommand } = request;
  switch (failure.kind) {
    case "rule-set-invalid":
    case "rule-set-not-upgraded":
      return mapRuleSetsFailureToFields({ failure, upgradeCommand });
    case "file-unreadable":
    case "file-malformed":
    case "unsupported-version":
    case "item-facts-in-page":
      return mapContentFileFailureToFields({ failure, upgradeCommand });
  }
};

const CATALOGUE_FAILURE_FIELDS: FailureFieldsTable<CatalogueFailure, UpgradeWording> = {
  "catalogue-not-read": mapCatalogueNotReadToFields,
  "symptom-unheld": ({ failure }) => [failure.kind, mapSymptomUnheldToText({ failure })],
};

export const mapCatalogueFailureToFields = (request: {
  readonly failure: CatalogueFailure;
  readonly upgradeCommand: string | undefined;
}): readonly string[] => mapFailureToFields({ table: CATALOGUE_FAILURE_FIELDS, wording: request });

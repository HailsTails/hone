import type { SourceCaseFault } from "../../../domain/rule-set/source-case-fault.ts";
import { mapFieldRefusedToFields } from "../field-refused-fields.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
  mapFailureToText,
} from "./failure-fields-table.ts";
import { mapTextsToLines, WHOLE_FILE } from "./refused-fields-text.ts";
import { SETTINGS_FAULT_FIELDS } from "./settings-fault-fields.ts";

export const SOURCE_CASE_FAULT_FIELDS: FailureFieldsTable<SourceCaseFault, unknown> = {
  "field-refused": ({ failure }) => mapFieldRefusedToFields({ field: failure, whole: WHOLE_FILE }),
  "case-layers-refused": ({ failure }) => [
    `case ${failure.sourceCase},`,
    ...mapFailureToFields({
      table: SETTINGS_FAULT_FIELDS,
      wording: { failure: failure.fault, whole: WHOLE_FILE },
    }),
  ],
};

export const mapSourceCaseFaultsToLines = (request: {
  readonly faults: readonly SourceCaseFault[];
}): string =>
  mapTextsToLines({
    texts: request.faults.map((failure) =>
      mapFailureToText({ table: SOURCE_CASE_FAULT_FIELDS, wording: { failure } }),
    ),
  });

import type { RecordsSplitFault } from "../../../domain/records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import type { FailureFieldsTable } from "../load-failures/failure-fields-table.ts";
import { VERSION_ONE_TEXT_FORM_REFUSALS } from "./version-one-field-refusal-fields.ts";

export const RECORDS_SPLIT_FAULT_FIELDS: FailureFieldsTable<RecordsSplitFault> = {
  "clause-without-discipline": ({ failure }) => [
    `exceptions.${failure.index}.clause`,
    JSON.stringify(failure.clause),
    `${VERSION_ONE_TEXT_FORM_REFUSALS["clause-address"]}, so it names no discipline and no discipline's file can hold it; fix its clause or remove it, then split again`,
  ],
  "keys-without-place": ({ failure }) => [
    "holds the keys",
    failure.keys.map((key) => JSON.stringify(key)).join(", "),
    "beside version and exceptions, and the split layout has no file to keep them in; remove them or keep them elsewhere, then split again",
  ],
};

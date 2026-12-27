import type { ToolFault } from "../../../domain/runner/tool-fault.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";
import { PIECE_FAULT_FIELDS } from "./piece-fault-fields.ts";

export const TOOL_FAULT_FIELDS: FailureFieldsTable<ToolFault, unknown> = {
  unconverted: ({ failure }) => [failure.text],
  "piece-unreadable": ({ failure }) => [
    `the piece ${failure.pieceFile} cannot be read:`,
    failure.detail,
  ],
  "piece-unbuilt": ({ failure }) => [
    `the piece ${failure.pieceFile} cannot be built:`,
    ...mapFailureToFields({ table: PIECE_FAULT_FIELDS, wording: { failure: failure.fault } }),
  ],
  "check-rule-missing": ({ failure }) => [
    `the check ${failure.ruleId} runs on ESLint, but no piece of this install holds its rule`,
  ],
  "namespace-plugin-unbuilt": ({ failure }) => [
    `the ${failure.namespace} plugin cannot be built:`,
    ...mapFailureToFields({ table: PIECE_FAULT_FIELDS, wording: { failure: failure.fault } }),
  ],
};

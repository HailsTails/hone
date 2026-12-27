import type { PieceDeclarationFault } from "../../../domain/rule-set/piece-declaration-fault.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";
import { mapRefusedFieldsToLines } from "./refused-fields-text.ts";

export const PIECE_DECLARATION_FAULT_FIELDS: FailureFieldsTable<PieceDeclarationFault, unknown> = {
  "piece-declaration-refused": ({ failure }) => [
    `the declaration of ${failure.check} is refused:`,
    mapRefusedFieldsToLines({ fields: failure.fields, whole: "the declaration" }),
  ],
  "implementation-missing": () => ["the referenced implementation is missing"],
  "implementation-held-elsewhere": () => [
    "an implementation reference must point to a piece declaring its implementation",
  ],
  "team-module-shared": () => ["a team piece must keep its module in its own piece folder"],
};

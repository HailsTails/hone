import type { FieldRefused } from "../json-values/field-refused.ts";
import type { ExecutionFailure } from "../process/execution-failure.ts";
import type { ParserText } from "./parser-text.ts";

export type MeasurementRequestFault =
  | { readonly kind: "measurement-arguments-refused"; readonly fields: readonly FieldRefused[] }
  | { readonly kind: "measurement-tree-unparseable"; readonly detail: ParserText<"json"> }
  | { readonly kind: "measurement-tree-refused"; readonly fields: readonly FieldRefused[] };

export type MeasurementReplyFault =
  | {
      readonly kind: "measurement-reply-unparseable";
      readonly status: number;
      readonly stderr: string;
      readonly detail: ParserText<"json">;
    }
  | {
      readonly kind: "measurement-reply-refused";
      readonly status: number;
      readonly stderr: string;
      readonly fields: readonly FieldRefused[];
    };

export type MeasurementFault =
  | MeasurementRequestFault
  | MeasurementReplyFault
  | { readonly kind: "measurement-unfinished"; readonly failure: ExecutionFailure };

import type { FieldRefused } from "../../../json-values/field-refused.ts";
import type { ExceptionKind } from "./exception-entry.ts";

export type ExceptionsFileFault =
  | FieldRefused
  | {
      readonly kind: "record-misplaced";
      readonly index: number;
      readonly record: ExceptionKind;
      readonly clause: string;
      readonly belongsIn: string;
    }
  | {
      readonly kind: "outside-record-folders";
      readonly exceptionsFolder: string;
      readonly recordFolders: readonly string[];
      readonly extension: string;
    };

export type RecordsSplitFault =
  | { readonly kind: "clause-without-discipline"; readonly index: number; readonly clause: string }
  | { readonly kind: "keys-without-place"; readonly keys: readonly string[] };

import type { FieldRefused } from "../json-values/field-refused.ts";

type WalkerContracts = readonly [
  "module-check",
  "prepared-check",
  "per-file-check",
  "file-check",
  "observers",
  "hits",
];

export type WalkerContract = WalkerContracts[number];

export const WALKER_CONTRACTS: WalkerContracts = [
  "module-check",
  "prepared-check",
  "per-file-check",
  "file-check",
  "observers",
  "hits",
];

type UntypedFileAnswers = readonly ["complete", "syntax", "code-lines"];

export type UntypedFileAnswer = UntypedFileAnswers[number];

export const UNTYPED_FILE_ANSWERS: UntypedFileAnswers = ["complete", "syntax", "code-lines"];

export type WalkerPieceFault =
  | { readonly kind: "piece-module-unloadable"; readonly path: string; readonly detail: string }
  | {
      readonly kind: "walker-answer-refused";
      readonly contract: WalkerContract;
      readonly fields: readonly FieldRefused[];
    }
  | { readonly kind: "typed-answer-without-types" }
  | { readonly kind: "untyped-answer-with-types"; readonly answered: UntypedFileAnswer }
  | { readonly kind: "hit-outside-bindings"; readonly check: string };

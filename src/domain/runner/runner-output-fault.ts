import type { FieldRefused } from "../json-values/field-refused.ts";
import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { ParserText } from "../report/parser-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { ObservedPair } from "./check-observations.ts";
import type { RunnerModuleFault } from "./runner-module-fault.ts";

export type RunnerOutputFault =
  | RunnerModuleFault
  | { readonly kind: "call-threw"; readonly detail: string }
  | { readonly kind: "output-refused"; readonly fields: readonly FieldRefused[] }
  | {
      readonly kind: "case-without-one-verdict";
      readonly check: CheckAddressText;
      readonly caseName: string;
    }
  | {
      readonly kind: "verdict-on-unknown-case";
      readonly check: CheckAddressText;
      readonly caseName: string;
    }
  | {
      readonly kind: "pair-not-requested";
      readonly observed: ObservedPair;
      readonly check: CheckAddressText;
      readonly file: RepoPath;
    }
  | { readonly kind: "exception-not-requested"; readonly check: CheckAddressText }
  | { readonly kind: "options-off-not-requested"; readonly check: CheckAddressText }
  | {
      readonly kind: "file-config-refused";
      readonly file: RepoPath;
      readonly fields: readonly FieldRefused[];
    }
  | {
      readonly kind: "case-unlinted";
      readonly caseName: string;
      readonly messages: readonly ParserText<"eslint">[];
    };

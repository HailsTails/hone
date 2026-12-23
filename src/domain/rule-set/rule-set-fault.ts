import type { FieldRefused } from "../report/field-refused.ts";
import type { UnconvertedText } from "../report/unconverted-text.ts";
import type { ClauseAddress } from "./clause-address-types.ts";
import type { ClauseId, RuleSetName } from "./identifier-types.ts";
import type { SourceCaseFault } from "./source-case-fault.ts";

export type RuleSetFault =
  | UnconvertedText
  | { readonly kind: "clause-cases-refused"; readonly faults: readonly SourceCaseFault[] }
  | { readonly kind: "fields-refused"; readonly fields: readonly FieldRefused[] }
  | { readonly kind: "folder-unresolvable"; readonly ruleSet: RuleSetName }
  | { readonly kind: "clause-without-piece"; readonly clause: ClauseAddress }
  | { readonly kind: "clause-without-examples"; readonly clause: ClauseAddress }
  | { readonly kind: "clause-without-forms"; readonly clause: ClauseAddress }
  | { readonly kind: "path-not-in-repository"; readonly file: string }
  | { readonly kind: "piece-module-missing"; readonly clause: ClauseId }
  | {
      readonly kind: "name-without-clause";
      readonly name: string;
      readonly ruleSet: RuleSetName;
    };

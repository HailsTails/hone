import type { VersionOneFieldRefused } from "../../report/upgrade/version-one-field-refused.ts";
import type { RuleSetName } from "../identifier-types.ts";
import type { SourceCaseFault } from "../source-case-fault.ts";
import type { ClauseAddress } from "./clause-address-types.ts";
import type { ClauseId } from "./version-one-identifier-types.ts";

export type ClauseWithoutForms = {
  readonly kind: "clause-without-forms";
  readonly clause: ClauseAddress;
};

export type VersionOneRuleSetFault =
  | {
      readonly kind: "version-one-fields-refused";
      readonly fields: readonly VersionOneFieldRefused[];
    }
  | { readonly kind: "clause-cases-refused"; readonly faults: readonly SourceCaseFault[] }
  | { readonly kind: "clause-without-piece"; readonly clause: ClauseAddress }
  | { readonly kind: "clause-without-examples"; readonly clause: ClauseAddress }
  | { readonly kind: "path-not-in-repository"; readonly file: string }
  | { readonly kind: "piece-module-missing"; readonly clause: ClauseId }
  | {
      readonly kind: "name-without-clause";
      readonly name: string;
      readonly ruleSet: RuleSetName;
    };

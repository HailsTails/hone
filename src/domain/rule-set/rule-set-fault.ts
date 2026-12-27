import type { FieldRefused } from "../report/field-refused.ts";
import type { RuleSetName } from "./identifier-types.ts";
import type { ClauseWithoutForms } from "./upgrade/version-one-rule-set-fault.ts";

export type RuleSetFault =
  | ClauseWithoutForms
  | { readonly kind: "fields-refused"; readonly fields: readonly FieldRefused[] }
  | { readonly kind: "folder-unresolvable"; readonly ruleSet: RuleSetName };

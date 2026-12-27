import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";
import type { CheckAddressText } from "../check-address-text.ts";

export type ClauseRepeatFault =
  | { readonly kind: "clause-listed-twice"; readonly clause: ClauseAddress }
  | {
      readonly kind: "clause-checked-twice";
      readonly symptom: string;
      readonly clause: ClauseAddress;
    }
  | { readonly kind: "form-listed-twice"; readonly clause: ClauseAddress; readonly form: string };

export type ClauseCatalogueFault =
  | ClauseRepeatFault
  | { readonly kind: "clause-unheld"; readonly clause: ClauseAddress }
  | { readonly kind: "seen-name-unheld"; readonly name: string }
  | {
      readonly kind: "check-out-of-sight";
      readonly check: CheckAddressText;
      readonly clause: ClauseAddress;
      readonly symptom: string;
    }
  | {
      readonly kind: "sighting-unchecked";
      readonly clause: ClauseAddress;
      readonly symptom: string;
    };

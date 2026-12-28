import type { FieldRefused } from "../../json-values/field-refused.ts";
import type { ClauseAddress } from "./clause-address-types.ts";

export type VersionOneNamesFault =
  | FieldRefused
  | { readonly kind: "clause-address-malformed"; readonly clause: string }
  | {
      readonly kind: "check-address-malformed";
      readonly clause: ClauseAddress;
      readonly check: string;
    }
  | { readonly kind: "check-named-twice"; readonly check: string }
  | { readonly kind: "clause-listed-twice"; readonly clause: ClauseAddress }
  | { readonly kind: "check-without-anchor"; readonly clause: ClauseAddress }
  | { readonly kind: "anchor-without-check"; readonly clause: ClauseAddress }
  | { readonly kind: "clause-of-another-rule-set"; readonly clause: ClauseAddress };

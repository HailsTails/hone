import type { FieldRefused } from "../../json-values/field-refused.ts";
import type { CaseNameFault } from "../case-name.ts";
import type { CheckAddressText } from "../check-address-text.ts";
import type { UnowedPointFault } from "../owed-points.ts";

export type VersionTwoNamesFault =
  | FieldRefused
  | CaseNameFault
  | UnowedPointFault
  | { readonly kind: "clause-key-malformed"; readonly clause: string }
  | { readonly kind: "check-named-twice"; readonly check: CheckAddressText };

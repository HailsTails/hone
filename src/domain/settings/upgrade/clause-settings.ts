import type { ReadonlyJsonValue } from "../../json-values/json-value.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";

export type ClauseSettings = readonly (readonly [
  ClauseAddress,
  { readonly [key: string]: ReadonlyJsonValue },
])[];

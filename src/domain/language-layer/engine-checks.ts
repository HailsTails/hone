import type { EngineId } from "../rule-set/identifier-types.ts";
import { type CheckAddressText, checkAddressTextOf } from "./check-address-text.ts";
import { mapCheckToEngineBinding } from "./rule-content.ts";
import type { Check } from "./symptom-catalogue.ts";

export const mapCatalogueToEngineChecks = (request: {
  readonly checks: readonly Check[];
  readonly engine: EngineId;
}): readonly CheckAddressText[] =>
  request.checks
    .filter((check) => mapCheckToEngineBinding({ check, engine: request.engine }) === "bound")
    .map((check) => checkAddressTextOf({ check }))
    .toSorted();

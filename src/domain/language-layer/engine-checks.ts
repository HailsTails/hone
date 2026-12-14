import type { EngineId } from "../rule-set/identifier-types.ts";
import { type CheckAddressText, checkAddressTextOf } from "./check-address-text.ts";
import type { Check } from "./symptom-catalogue.ts";

export const mapCatalogueToEngineChecks = (request: {
  readonly checks: readonly Check[];
  readonly engine: EngineId;
}): readonly CheckAddressText[] =>
  request.checks
    .filter(({ engines }) => engines.some(({ name }) => name === request.engine))
    .map((check) => checkAddressTextOf({ check }))
    .toSorted();

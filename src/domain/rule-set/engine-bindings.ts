import {
  type CheckAddressText,
  mapCheckToAddressText,
} from "../language-layer/check-address-text.ts";
import type { Check, CheckContent, Engine } from "../language-layer/symptom-catalogue.ts";
import type { Result } from "../result.ts";

export type EngineBindings = ReadonlyMap<CheckAddressText, readonly Engine[]>;

export type ChecksUnrun = {
  readonly kind: "checks-unrun";
  readonly checks: readonly CheckAddressText[];
};

export const createChecks = (request: {
  readonly checks: readonly CheckContent[];
  readonly bindings: EngineBindings;
}): Result<readonly Check[], ChecksUnrun> => {
  const checks = request.checks.map((check): Check => ({
    ...check,
    engines: request.bindings.get(mapCheckToAddressText({ check })) ?? [],
  }));
  const unrun = checks
    .filter(({ engines }) => engines.length === 0)
    .map((check) => mapCheckToAddressText({ check }));
  return unrun.length > 0
    ? { outcome: "failed", error: { kind: "checks-unrun", checks: unrun } }
    : { outcome: "ok", value: checks };
};

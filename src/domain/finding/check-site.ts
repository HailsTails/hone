import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import { qualifiedAddressOf, qualifiedCheckAddressOf } from "../language-layer/check-address.ts";
import type { CheckEngines, ObservedCheckMiss } from "../language-layer/rule-content.ts";
import {
  type Check,
  type CheckAddress,
  mapCheckToAddress,
} from "../language-layer/symptom-catalogue.ts";
import type { Result } from "../result.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import type { CheckFinding } from "./governance.ts";

export type CheckSite =
  | { readonly sited: "check"; readonly check: CheckAddress; readonly mechanism: EngineId }
  | {
      readonly sited: "unchecked-check";
      readonly address: CheckAddressText;
      readonly mechanism: EngineId;
    };

type CheckedAddress = Pick<CheckFinding, "check" | "mechanism" | "ruleSet">;

type SiteEngines<Held extends Check = Check> = Pick<CheckEngines<Held>, "checkOnEngine">;

const createCheckSite = (request: {
  readonly resolved: Result<Check, ObservedCheckMiss>;
  readonly observation: CheckedAddress;
}): CheckSite => {
  const {
    resolved,
    observation: { mechanism, check: address, ruleSet },
  } = request;
  return resolved.outcome === "failed"
    ? { sited: "unchecked-check", address: qualifiedAddressOf({ ruleSet, address }), mechanism }
    : { sited: "check", check: mapCheckToAddress({ check: resolved.value }), mechanism };
};

export const locateCheckSite = <Held extends Check>(request: {
  readonly engines: SiteEngines<Held>;
  readonly observation: CheckedAddress;
}): {
  readonly site: CheckSite;
  readonly check: Result<Held, ObservedCheckMiss>;
} => {
  const check = request.engines.checkOnEngine(request.observation);
  return { site: createCheckSite({ resolved: check, observation: request.observation }), check };
};

export const checkSiteText = ({ site }: { readonly site: CheckSite }): string =>
  `${site.sited === "check" ? qualifiedCheckAddressOf({ check: site.check }) : site.address} ${site.mechanism}`;

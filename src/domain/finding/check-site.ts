import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import { qualifiedAddressOf, qualifiedCheckAddressOf } from "../language-layer/check-address.ts";
import type { CheckEngines, ObservedCheckMiss } from "../language-layer/rule-content.ts";
import type { Check, CheckAddress, SymptomCatalogue } from "../language-layer/symptom-catalogue.ts";
import type { Result } from "../result.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { resolveObservedCheck } from "./finding-check.ts";
import type { AttributedCheckException, CheckFinding } from "./governance.ts";

export type CheckSite =
  | { readonly sited: "check"; readonly address: CheckAddress; readonly mechanism: EngineId }
  | {
      readonly sited: "unchecked-check";
      readonly address: CheckAddressText;
      readonly mechanism: EngineId;
    };

type CheckedAddress = Pick<CheckFinding, "check" | "mechanism" | "ruleSet">;

type ResolvedCheck =
  | { readonly resolved: "check"; readonly check: CheckAddress }
  | { readonly resolved: "none" };

const createCheckSite = (request: {
  readonly resolved: ResolvedCheck;
  readonly observation: CheckedAddress;
}): CheckSite => {
  const {
    resolved,
    observation: { mechanism, check: address, ruleSet },
  } = request;
  if (resolved.resolved === "none") {
    return {
      sited: "unchecked-check",
      address: qualifiedAddressOf({ ruleSet, address }),
      mechanism,
    };
  }
  const { name, symptom } = resolved.check;
  return {
    sited: "check",
    address: { name, symptom: { name: symptom.name, ruleSet: symptom.ruleSet } },
    mechanism,
  };
};

export const findingSiteOf = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly finding: CheckedAddress;
}): CheckSite =>
  createCheckSite({
    resolved: resolveObservedCheck({ catalogue: request.catalogue, observation: request.finding }),
    observation: request.finding,
  });

export const locateRenderedFinding = (request: {
  readonly finding: CheckedAddress;
  readonly engines: CheckEngines;
}): { readonly site: CheckSite; readonly check: Result<Check, ObservedCheckMiss> } => {
  const { finding } = request;
  const check = request.engines.checkOnEngine({
    ruleSet: finding.ruleSet,
    check: finding.check,
    engine: finding.mechanism,
  });
  const resolved: ResolvedCheck =
    check.outcome === "ok" ? { resolved: "check", check: check.value } : { resolved: "none" };
  return { site: createCheckSite({ resolved, observation: finding }), check };
};

export const locateNativeException = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly exception: AttributedCheckException;
}): CheckSite =>
  createCheckSite({
    resolved: resolveObservedCheck({
      catalogue: request.catalogue,
      observation: request.exception,
    }),
    observation: request.exception,
  });

export const nativeSitesOf = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly exception: AttributedCheckException;
}): readonly CheckSite[] => [locateNativeException(request)];

export const checkSiteText = ({ site }: { readonly site: CheckSite }): string =>
  `${site.sited === "check" ? qualifiedCheckAddressOf({ check: site.address }) : site.address} ${site.mechanism}`;

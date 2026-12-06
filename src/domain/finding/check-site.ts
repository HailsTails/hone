import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import { qualifiedAddressOf, qualifiedCheckAddressOf } from "../language-layer/check-address.ts";
import type { CheckEngines, ObservedCheckMiss } from "../language-layer/rule-content.ts";
import type { Check } from "../language-layer/symptom-catalogue.ts";
import type { Result } from "../result.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { resolveObservedCheck } from "./finding-check.ts";
import type { AttributedCheckException, CheckFinding } from "./governance.ts";

export type CheckSite<Held extends Check = Check> =
  | { readonly sited: "check"; readonly check: Held; readonly mechanism: EngineId }
  | {
      readonly sited: "unchecked-check";
      readonly address: CheckAddressText;
      readonly mechanism: EngineId;
    };

type CheckedAddress = Pick<CheckFinding, "check" | "mechanism" | "ruleSet">;

type SiteEngines<Held extends Check> = Pick<CheckEngines<Held>, "checkOnEngine">;

const createCheckSite = <Held extends Check>(request: {
  readonly resolved: Result<Held, ObservedCheckMiss>;
  readonly observation: CheckedAddress;
}): CheckSite<Held> => {
  const {
    resolved,
    observation: { mechanism, check: address, ruleSet },
  } = request;
  return resolved.outcome === "failed"
    ? { sited: "unchecked-check", address: qualifiedAddressOf({ ruleSet, address }), mechanism }
    : { sited: "check", check: resolved.value, mechanism };
};

export const findingSiteOf = <Held extends Check>(request: {
  readonly engines: SiteEngines<Held>;
  readonly finding: CheckedAddress;
}): CheckSite<Held> =>
  createCheckSite({
    resolved: resolveObservedCheck({ engines: request.engines, observation: request.finding }),
    observation: request.finding,
  });

export const locateRenderedFinding = <Held extends Check>(request: {
  readonly finding: CheckedAddress;
  readonly engines: SiteEngines<Held>;
}): {
  readonly site: CheckSite<Held>;
  readonly check: Result<Held, ObservedCheckMiss>;
} => {
  const check = resolveObservedCheck({ engines: request.engines, observation: request.finding });
  return { site: createCheckSite({ resolved: check, observation: request.finding }), check };
};

export const locateNativeException = <Held extends Check>(request: {
  readonly engines: SiteEngines<Held>;
  readonly exception: AttributedCheckException;
}): CheckSite<Held> =>
  createCheckSite({
    resolved: resolveObservedCheck({
      engines: request.engines,
      observation: request.exception,
    }),
    observation: request.exception,
  });

export const nativeSitesOf = <Held extends Check>(request: {
  readonly engines: SiteEngines<Held>;
  readonly exception: AttributedCheckException;
}): readonly CheckSite<Held>[] => [locateNativeException(request)];

export const checkSiteText = ({ site }: { readonly site: CheckSite }): string =>
  `${site.sited === "check" ? qualifiedCheckAddressOf({ check: site.check }) : site.address} ${site.mechanism}`;

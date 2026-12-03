import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import { qualifiedAddressOf, qualifiedCheckAddressOf } from "../language-layer/check-address.ts";
import type { CheckPage, CheckPages } from "../language-layer/rule-content.ts";
import type { Check } from "../language-layer/symptom-catalogue.ts";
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

type HeldCatalogue<Held extends Check> = { readonly checks: readonly Held[] };

const createCheckSite = <Held extends Check>(request: {
  readonly resolved:
    | { readonly resolved: "check"; readonly check: Held }
    | { readonly resolved: "none" };
  readonly observation: CheckedAddress;
}): CheckSite<Held> => {
  const {
    resolved,
    observation: { mechanism, check: address, ruleSet },
  } = request;
  return resolved.resolved === "none"
    ? {
        sited: "unchecked-check",
        address: qualifiedAddressOf({ ruleSet, address }),
        mechanism,
      }
    : { sited: "check", check: resolved.check, mechanism };
};

export const findingSiteOf = <Held extends Check>(request: {
  readonly catalogue: HeldCatalogue<Held>;
  readonly finding: CheckedAddress;
}): CheckSite<Held> =>
  createCheckSite({
    resolved: resolveObservedCheck({ catalogue: request.catalogue, observation: request.finding }),
    observation: request.finding,
  });

export const locateRenderedFinding = <Held extends Check>(request: {
  readonly finding: CheckedAddress;
  readonly pages: CheckPages<Held>;
}): { readonly site: CheckSite<Held>; readonly page: CheckPage<Held> } => {
  const { finding } = request;
  const page = request.pages.checkPage({ ...finding, engine: finding.mechanism });
  return { site: createCheckSite({ resolved: page, observation: finding }), page };
};

export const locateNativeException = <Held extends Check>(request: {
  readonly catalogue: HeldCatalogue<Held>;
  readonly exception: AttributedCheckException;
}): CheckSite<Held> =>
  createCheckSite({
    resolved: resolveObservedCheck({
      catalogue: request.catalogue,
      observation: request.exception,
    }),
    observation: request.exception,
  });

export const nativeSitesOf = <Held extends Check>(request: {
  readonly catalogue: HeldCatalogue<Held>;
  readonly exception: AttributedCheckException;
}): readonly CheckSite<Held>[] => [locateNativeException(request)];

export const checkSiteText = ({ site }: { readonly site: CheckSite }): string =>
  `${site.sited === "check" ? qualifiedCheckAddressOf({ check: site.check }) : site.address} ${site.mechanism}`;

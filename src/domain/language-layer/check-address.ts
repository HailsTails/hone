import type { ClauseAddress, RuleSetIdentity } from "../rule-set/clause-address-types.ts";
import { sameClauseAddress } from "../rule-set/clause-address.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { ownedNameText } from "../rule-set/rule-set-identity.ts";
import { type CheckAddressText, checkAddressTextOf } from "./check-address-text.ts";
import type {
  Check,
  CheckAddress,
  CheckContent,
  Engine,
  SymptomCatalogue,
} from "./symptom-catalogue.ts";

export type FoundCheck<Held extends Check = Check> =
  | { readonly found: "check"; readonly check: Held }
  | { readonly found: "none" };

const NO_CHECK: { readonly found: "none" } = { found: "none" };

const foundAmong = (request: { readonly checks: readonly Check[] }): FoundCheck => {
  const [check] = request.checks;
  return check === undefined ? NO_CHECK : { found: "check", check };
};

export const checkAddressOf = (request: { readonly check: CheckAddress }): CheckAddressText =>
  checkAddressTextOf(request);

export const qualifiedCheckAddressOf = (request: { readonly check: CheckAddress }): string =>
  ownedNameText({ ruleSet: request.check.symptom.ruleSet, name: checkAddressTextOf(request) });

export const qualifiedAddressOf = (request: {
  readonly ruleSet: RuleSetIdentity;
  readonly address: CheckAddressText;
}): CheckAddressText => ownedNameText({ ruleSet: request.ruleSet, name: request.address });

const findCheck = <Held extends Check>(request: {
  readonly catalogue: { readonly checks: readonly Held[] };
  readonly key: (check: Held) => string;
  readonly address: string;
}): FoundCheck<Held> => {
  const check = request.catalogue.checks.find((check) => request.key(check) === request.address);
  return check === undefined ? NO_CHECK : { found: "check", check };
};

export const checkAt = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly address: string;
}): FoundCheck => findCheck({ ...request, key: (check) => checkAddressOf({ check }) });

export const findQualifiedCheck = <Held extends Check>(request: {
  readonly catalogue: { readonly checks: readonly Held[] };
  readonly ruleSet: RuleSetIdentity;
  readonly address: CheckAddressText;
}): FoundCheck<Held> => {
  const address = qualifiedAddressOf(request);
  return findCheck({
    ...request,
    address,
    key: (check) => qualifiedCheckAddressOf({ check }),
  });
};

export const findCheckEngine = (request: {
  readonly check: Pick<Check, "engines">;
  readonly engine: EngineId;
}): Engine | undefined => request.check.engines.find(({ name }) => name === request.engine);

export const checksOf = <Each extends CheckContent>(request: {
  readonly catalogue: { readonly checks: readonly Each[] };
  readonly clause: ClauseAddress;
}): readonly (Each & { readonly clause: ClauseAddress })[] =>
  request.catalogue.checks.filter(
    (check): check is Each & { readonly clause: ClauseAddress } =>
      check.clause !== undefined &&
      sameClauseAddress({ left: check.clause, right: request.clause }) === "same",
  );

export type NamedCheck =
  | { readonly named: "unnamed" }
  | { readonly named: "check"; readonly check: Check }
  | { readonly named: "not-of-the-clause"; readonly address: string };

export const checkNamedAt = (request: {
  readonly catalogue: Pick<SymptomCatalogue, "checks">;
  readonly clause: ClauseAddress;
  readonly address: string | undefined;
}): NamedCheck => {
  const { address } = request;
  if (address === undefined) {
    return { named: "unnamed" };
  }
  const found = foundAmong({
    checks: checksOf(request).filter((check) => checkAddressOf({ check }) === address),
  });
  return found.found === "check"
    ? { named: "check", check: found.check }
    : { named: "not-of-the-clause", address };
};

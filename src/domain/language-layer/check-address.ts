import type { RuleSetIdentity } from "../rule-set/clause-address-types.ts";
import { ownedNameText } from "../rule-set/rule-set-identity.ts";
import { type CheckAddressText, checkAddressTextOf } from "./check-address-text.ts";
import type { CheckAddress } from "./symptom-catalogue.ts";

export const checkAddressOf = (request: { readonly check: CheckAddress }): CheckAddressText =>
  checkAddressTextOf(request);

export const qualifiedCheckAddressOf = (request: { readonly check: CheckAddress }): string =>
  ownedNameText({ ruleSet: request.check.symptom.ruleSet, name: checkAddressTextOf(request) });

export const qualifiedAddressOf = (request: {
  readonly ruleSet: RuleSetIdentity;
  readonly address: CheckAddressText;
}): CheckAddressText => ownedNameText({ ruleSet: request.ruleSet, name: request.address });

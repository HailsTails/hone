import type { RuleSetIdentity } from "../rule-set/rule-set-identity-types.ts";
import { ownedNameText } from "../rule-set/rule-set-identity.ts";
import { type CheckAddressText, mapCheckToAddressText } from "./check-address-text.ts";
import type { CheckAddress } from "./symptom-catalogue.ts";

export const qualifiedCheckAddressOf = (request: {
  readonly check: CheckAddress;
}): CheckAddressText =>
  ownedNameText({ ruleSet: request.check.symptom.ruleSet, name: mapCheckToAddressText(request) });

export const qualifiedAddressOf = (request: {
  readonly ruleSet: RuleSetIdentity;
  readonly address: CheckAddressText;
}): CheckAddressText => ownedNameText({ ruleSet: request.ruleSet, name: request.address });

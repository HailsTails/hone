import {
  CHECK_ADDRESS_FORM,
  CHECK_ADDRESS_SEPARATOR,
  type CheckAddressText,
  isCheckAddressText,
} from "../language-layer/check-address-text.ts";
import type { CheckAddress } from "../language-layer/symptom-catalogue.ts";
import { RULE_SET_SEPARATOR } from "../rule-set/rule-set-facts.ts";
import {
  type OwnedName,
  ownedNameOf,
  ownedNameText,
  sameOwnedName,
} from "../rule-set/rule-set-identity.ts";
import type { ClauseAddress } from "../rule-set/upgrade/clause-address-types.ts";

export type ListedAddress = {
  readonly ruleSet: ClauseAddress["ruleSet"];
  readonly check: CheckAddressText;
};

export const LISTED_ADDRESS_FORM = `[<ruleSet>${RULE_SET_SEPARATOR}]${CHECK_ADDRESS_FORM}`;

export const listedAddressOf = (request: { readonly text: string }): ListedAddress | undefined => {
  const owned = ownedNameOf({ text: request.text });
  return owned === "not-an-owned-name" || !isCheckAddressText(owned.name)
    ? undefined
    : { ruleSet: owned.ruleSet, check: owned.name };
};

const ownedNameOfAddress = (request: { readonly address: ListedAddress }): OwnedName => ({
  ruleSet: request.address.ruleSet,
  name: request.address.check,
});

export const mapListedAddressToCheckAddress = (request: {
  readonly address: ListedAddress;
}): CheckAddress => {
  const { ruleSet, check } = request.address;
  const separator = check.indexOf(CHECK_ADDRESS_SEPARATOR);
  return {
    name: check.slice(separator + 1),
    symptom: { ruleSet, name: check.slice(0, separator) },
  };
};

export const listedAddressText = (request: { readonly address: ListedAddress }): string =>
  ownedNameText(ownedNameOfAddress(request));

export const sameListedAddress = (request: {
  readonly left: ListedAddress;
  readonly right: ListedAddress;
}): "same" | "different" =>
  sameOwnedName({
    left: ownedNameOfAddress({ address: request.left }),
    right: ownedNameOfAddress({ address: request.right }),
  });

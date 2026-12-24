import { isCatalogueName, type CatalogueName } from "./catalogue-name.ts";

export const CHECK_ADDRESS_SEPARATOR = "#";

export type CheckNames = { readonly symptom: CatalogueName; readonly check: CatalogueName };

export const createCheckNames = (request: {
  readonly symptom: string;
  readonly check: string;
}): CheckNames | undefined => {
  const { symptom, check } = request;
  return isCatalogueName(symptom) && isCatalogueName(check) ? { symptom, check } : undefined;
};

export const mapTextToCheckNames = (request: { readonly text: string }): CheckNames | undefined => {
  const [symptom, check, trailingSegment] = request.text.split(CHECK_ADDRESS_SEPARATOR);
  return trailingSegment === undefined && symptom !== undefined && check !== undefined
    ? createCheckNames({ symptom, check })
    : undefined;
};

export type CheckAddressText = `${string}#${string}`;

export const isCheckAddressText = (text: string): text is CheckAddressText =>
  mapTextToCheckNames({ text }) !== undefined;

export type AddressedCheck = { readonly name: string; readonly symptom: { readonly name: string } };

export const mapCheckToAddressText = (request: {
  readonly check: AddressedCheck;
}): CheckAddressText =>
  `${request.check.symptom.name}${CHECK_ADDRESS_SEPARATOR}${request.check.name}`;

export const mapCheckNamesToAddressText = (names: CheckNames): CheckAddressText =>
  mapCheckToAddressText({ check: { name: names.check, symptom: { name: names.symptom } } });

export const CHECK_ADDRESS_FORM = mapCheckToAddressText({
  check: { name: "<check>", symptom: { name: "<symptom>" } },
});

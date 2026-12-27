import { mapCheckToAddressText } from "../language-layer/check-address-text.ts";
import type { SymptomAddress } from "../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { RuleSetIdentity } from "../rule-set/rule-set-identity-types.ts";
import { type OwnedName, ownedNameText } from "../rule-set/rule-set-identity.ts";
import type { AnsweredFile } from "./checks-run-report.ts";

export type AnsweredKey = `symptom:${string}` | `check:${string}`;

export type AnsweredByPlace = ReadonlyMap<RepoPath, ReadonlySet<AnsweredKey>>;

export const createSymptomAnsweredKey = (request: {
  readonly symptom: SymptomAddress;
}): AnsweredKey => `symptom:${ownedNameText(request.symptom)}`;

const createAddressAnsweredKey = (request: { readonly address: OwnedName }): AnsweredKey =>
  `check:${ownedNameText(request.address)}`;

export const createCheckAnsweredKey = (request: {
  readonly symptom: SymptomAddress;
  readonly check: string;
}): AnsweredKey =>
  createAddressAnsweredKey({
    address: {
      ruleSet: request.symptom.ruleSet,
      name: mapCheckToAddressText({ check: { name: request.check, symptom: request.symptom } }),
    },
  });

export const createAnsweredByPlace = (request: {
  readonly answered: readonly AnsweredFile[];
}): AnsweredByPlace =>
  new Map(
    [...Map.groupBy(request.answered, ({ file }) => file)].map(([file, answers]) => [
      file,
      new Set(
        answers.map(({ ruleSet, symptom, check }) =>
          check === undefined
            ? createSymptomAnsweredKey({ symptom: { ruleSet, name: symptom } })
            : createCheckAnsweredKey({ symptom: { ruleSet, name: symptom }, check }),
        ),
      ),
    ]),
  );

export const mapAnsweredByPlaceToHolding = (request: {
  readonly byPlace: AnsweredByPlace;
  readonly file: RepoPath;
  readonly ruleSet: RuleSetIdentity;
  readonly symptom: string;
  readonly address: string;
}): "holds" | "does-not-hold" => {
  const answers = request.byPlace.get(request.file);
  const { ruleSet } = request;
  return answers !== undefined &&
    (answers.has(createSymptomAnsweredKey({ symptom: { ruleSet, name: request.symptom } })) ||
      answers.has(createAddressAnsweredKey({ address: { ruleSet, name: request.address } })))
    ? "holds"
    : "does-not-hold";
};

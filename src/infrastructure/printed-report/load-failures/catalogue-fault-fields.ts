import type { CatalogueFault } from "../../../domain/language-layer/catalogue-fault.ts";
import { CLAUSE_CATALOGUE_FAULT_FIELDS } from "../upgrade/clause-catalogue-fault-fields.ts";
import { mapRepeatToFields, mapUnheldNameToFields } from "./catalogue-holding-fields.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";

export const CATALOGUE_FAULT_FIELDS: FailureFieldsTable<CatalogueFault> = {
  ...CLAUSE_CATALOGUE_FAULT_FIELDS,
  "name-listed-twice": ({ failure }) =>
    mapRepeatToFields({ holder: `${failure.listing} holds`, held: failure.name }),
  "form-declared-twice": ({ failure }) =>
    mapRepeatToFields({ holder: "the forms of checks hold", held: failure.form }),
  "fix-declared-twice": ({ failure }) =>
    mapRepeatToFields({ holder: "the fixes of checks hold", held: failure.fix }),
  "example-listed-twice": ({ failure }) =>
    mapRepeatToFields({ holder: `the examples of ${failure.recipe} hold`, held: failure.example }),
  "case-indicated-twice": ({ failure }) =>
    mapRepeatToFields({ holder: `the cases of ${failure.symptom} hold`, held: failure.case }),
  "situation-indicated-twice": ({ failure }) =>
    mapRepeatToFields({
      holder: `the cases of ${failure.symptom} hold`,
      held: `${failure.case}: ${failure.situation}`,
    }),
  "case-misnamed": ({ failure }) => [
    `cases names ${failure.name}, which its title ${failure.title} names ${failure.titled}`,
  ],
  "point-unowed": ({ failure }) => [
    `${failure.symptom} points ${failure.case} at ${failure.point}, which ${failure.case} does not owe`,
  ],
  "divergent-bindings": ({ failure }) => [
    failure.symptom,
    "has authorised-location correct uses that bind differently",
  ],
  "binding-not-reported": ({ failure }) => [
    `${failure.symptom} binds ${failure.specific}, which none of its checks reports`,
  ],
  "check-unheld": ({ failure }) =>
    mapUnheldNameToFields({
      holder: `the example ${failure.example} of ${failure.recipe} answers`,
      name: failure.check,
    }),
  "example-not-indicated": ({ failure }) => [
    `the example ${failure.example} of ${failure.recipe} answers ${failure.check},`,
    `but ${failure.recipe} serves ${failure.serves.join(", ")}, none of which ${failure.symptom} indicates`,
  ],
  "example-form-undeclared": ({ failure }) => [
    `the example ${failure.example} of ${failure.recipe} answers the form ${failure.form},`,
    `but ${failure.check} has no form of its own by that name`,
  ],
  "recipe-not-indicated": ({ failure }) => [
    `${failure.symptom} lists the recipe ${failure.recipe},`,
    `but ${failure.recipe} serves ${failure.serves.join(", ")}, none of which ${failure.symptom} indicates`,
  ],
  "name-unheld": ({ failure }) =>
    mapUnheldNameToFields({ holder: `${failure.listing} names`, name: failure.name }),
  "record-kind-missing": ({ failure }) => [
    `recordKinds holds no ${failure.recordKind}, which every symptom takes`,
  ],
  "form-without-a-fix": ({ failure }) => [
    `${failure.check} has no fix for its form ${failure.form}`,
  ],
  "fix-for-an-undeclared-form": ({ failure }) => [
    `${failure.check} has a fix for ${failure.form}, which none of its pieces reports`,
  ],
};

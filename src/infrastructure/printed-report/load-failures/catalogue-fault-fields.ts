import type { CatalogueFault } from "../../../domain/language-layer/catalogue-fault.ts";
import { clauseAddressText } from "../../../domain/rule-set/clause-address.ts";
import type { FailureFieldsTable } from "./failure-fields-table.ts";

const HELD_TWICE = "more than once";

const NOT_HELD = "which the catalogue does not hold";

export const CATALOGUE_FAULT_FIELDS: FailureFieldsTable<CatalogueFault, unknown> = {
  "name-listed-twice": ({ failure }) => [failure.listing, "holds", failure.name, HELD_TWICE],
  "clause-listed-twice": ({ failure }) => [
    "clauses holds",
    clauseAddressText({ address: failure.clause }),
    HELD_TWICE,
  ],
  "clause-checked-twice": ({ failure }) => [
    `the checks of ${failure.symptom} name`,
    clauseAddressText({ address: failure.clause }),
    HELD_TWICE,
  ],
  "form-declared-twice": ({ failure }) => ["the forms of checks hold", failure.form, HELD_TWICE],
  "fix-declared-twice": ({ failure }) => ["the fixes of checks hold", failure.fix, HELD_TWICE],
  "form-listed-twice": ({ failure }) => [
    `the forms of ${clauseAddressText({ address: failure.clause })} hold`,
    failure.form,
    HELD_TWICE,
  ],
  "example-listed-twice": ({ failure }) => [
    `the examples of ${failure.recipe} hold`,
    failure.example,
    HELD_TWICE,
  ],
  "case-indicated-twice": ({ failure }) => [
    `the cases of ${failure.symptom} hold`,
    failure.case,
    HELD_TWICE,
  ],
  "situation-indicated-twice": ({ failure }) => [
    `the cases of ${failure.symptom} hold`,
    `${failure.case}: ${failure.situation}`,
    HELD_TWICE,
  ],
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
  "check-unheld": ({ failure }) => [
    `the example ${failure.example} of ${failure.recipe} answers ${failure.check}, ${NOT_HELD}`,
  ],
  "example-not-indicated": ({ failure }) => [
    `the example ${failure.example} of ${failure.recipe} answers ${failure.check},`,
    `but ${failure.recipe} serves ${failure.serves.join(", ")}, none of which ${failure.symptom} indicates`,
  ],
  "recipe-not-indicated": ({ failure }) => [
    `${failure.symptom} lists the recipe ${failure.recipe},`,
    `but ${failure.recipe} serves ${failure.serves.join(", ")}, none of which ${failure.symptom} indicates`,
  ],
  "name-unheld": ({ failure }) => [`${failure.listing} names ${failure.name}, ${NOT_HELD}`],
  "clause-unheld": ({ failure }) => [
    `checks names ${clauseAddressText({ address: failure.clause })}, ${NOT_HELD}`,
  ],
  "record-kind-missing": ({ failure }) => [
    `recordKinds holds no ${failure.recordKind}, which every symptom takes`,
  ],
  "check-out-of-sight": ({ failure }) => [
    `checks names ${failure.check} on ${clauseAddressText({ address: failure.clause })}, which does not see ${failure.symptom}`,
  ],
  "form-without-a-fix": ({ failure }) => [
    `${failure.check} has no fix for its form ${failure.form}`,
  ],
  "fix-for-an-undeclared-form": ({ failure }) => [
    `${failure.check} has a fix for ${failure.form}, which none of its pieces reports`,
  ],
  "sighting-unchecked": ({ failure }) => [
    `${clauseAddressText({ address: failure.clause })} sees ${failure.symptom}, which no check names`,
  ],
};

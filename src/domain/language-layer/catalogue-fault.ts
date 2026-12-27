import type { ClauseAddress } from "../rule-set/upgrade/clause-address-types.ts";
import type { RecordKindName } from "./authored-item-types.ts";
import type { BindingFault } from "./binding-invariants.ts";
import type { CaseNameFault } from "./case-name.ts";
import type { CheckAddressText } from "./check-address-text.ts";
import type { UnowedPointFault } from "./owed-points.ts";
import type { ExampleFault } from "./recipe-examples.ts";
import type { RecipeFault } from "./recipe-reach.ts";

type CatalogueListings = readonly [
  "principles",
  "rules",
  "cases",
  "recipes",
  "recordKinds",
  "symptoms",
  "clauses",
  "checks",
];

export type CatalogueListing = CatalogueListings[number];

export const CATALOGUE_LISTINGS: CatalogueListings = [
  "principles",
  "rules",
  "cases",
  "recipes",
  "recordKinds",
  "symptoms",
  "clauses",
  "checks",
];

export type RepeatFault =
  | {
      readonly kind: "name-listed-twice";
      readonly listing: CatalogueListing;
      readonly name: string;
    }
  | { readonly kind: "clause-listed-twice"; readonly clause: ClauseAddress }
  | {
      readonly kind: "clause-checked-twice";
      readonly symptom: string;
      readonly clause: ClauseAddress;
    }
  | { readonly kind: "form-declared-twice"; readonly form: string }
  | { readonly kind: "fix-declared-twice"; readonly fix: string }
  | { readonly kind: "form-listed-twice"; readonly clause: ClauseAddress; readonly form: string }
  | { readonly kind: "example-listed-twice"; readonly recipe: string; readonly example: string }
  | { readonly kind: "case-indicated-twice"; readonly symptom: string; readonly case: string }
  | {
      readonly kind: "situation-indicated-twice";
      readonly symptom: string;
      readonly case: string;
      readonly situation: string;
    };

export type CatalogueFault =
  | RepeatFault
  | CaseNameFault
  | UnowedPointFault
  | BindingFault
  | ExampleFault
  | RecipeFault
  | {
      readonly kind: "name-unheld";
      readonly listing: CatalogueListing;
      readonly name: string;
    }
  | { readonly kind: "clause-unheld"; readonly clause: ClauseAddress }
  | { readonly kind: "record-kind-missing"; readonly recordKind: RecordKindName }
  | {
      readonly kind: "check-out-of-sight";
      readonly check: CheckAddressText;
      readonly clause: ClauseAddress;
      readonly symptom: string;
    }
  | {
      readonly kind: "form-without-a-fix";
      readonly check: CheckAddressText;
      readonly form: string;
    }
  | {
      readonly kind: "fix-for-an-undeclared-form";
      readonly check: CheckAddressText;
      readonly form: string;
    }
  | {
      readonly kind: "sighting-unchecked";
      readonly clause: ClauseAddress;
      readonly symptom: string;
    };

export const listRepeats = <Entry>(request: {
  readonly entries: readonly Entry[];
  readonly mapEntryToKey: (entry: Entry) => string;
}): readonly Entry[] => {
  const keys = request.entries.map((entry) => request.mapEntryToKey(entry));
  return request.entries.filter(
    (entry, index) => keys.indexOf(request.mapEntryToKey(entry)) !== index,
  );
};

export const findNamesListedTwice = (request: {
  readonly listing: CatalogueListing;
  readonly names: readonly string[];
}): readonly RepeatFault[] =>
  listRepeats({ entries: request.names, mapEntryToKey: (name) => name }).map((name) => ({
    kind: "name-listed-twice",
    listing: request.listing,
    name,
  }));

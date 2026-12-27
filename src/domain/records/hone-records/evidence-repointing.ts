import type { FieldPath } from "../../json-values/field-refused.ts";
import type { Why, WhyChain } from "../why-chain.ts";
import type { Owing, StatedHolding } from "./hone-record.ts";

export type ChangedField = {
  readonly path: FieldPath;
  readonly role: "kept" | "repointable";
};

type Compared<Value> = { readonly held: Value; readonly given: Value };

type FieldTable<Value> = {
  readonly [Field in keyof Value]-?: (request: Compared<Value>) => readonly ChangedField[];
};

type StatedOwing = { readonly case: string; readonly owes: string };

const MATCHED_BY_IDENTITY = (): readonly ChangedField[] => [];

const STATED_ON_BOTH = (): readonly ChangedField[] => [];

const mapTextsToChangedFields = (request: {
  readonly path: FieldPath;
  readonly role: ChangedField["role"];
  readonly held: string;
  readonly given: string;
}): readonly ChangedField[] =>
  request.held === request.given ? [] : [{ path: request.path, role: request.role }];

const mapTableToChangedFields = <Value>(request: {
  readonly table: FieldTable<Value>;
  readonly compared: Compared<Value>;
}): readonly ChangedField[] =>
  Object.values<(compared: Compared<Value>) => readonly ChangedField[]>(request.table).flatMap(
    (compare) => compare(request.compared),
  );

const createWhyTable = (request: { readonly position: number }): FieldTable<Why> => ({
  why: ({ held, given }) =>
    mapTextsToChangedFields({
      role: "kept",
      path: ["whyChain", "whys", request.position, "why"],
      held: held.why,
      given: given.why,
    }),
  because: ({ held, given }) =>
    mapTextsToChangedFields({
      role: "kept",
      path: ["whyChain", "whys", request.position, "because"],
      held: held.because,
      given: given.because,
    }),
  evidence: ({ held, given }) =>
    mapTextsToChangedFields({
      role: "repointable",
      path: ["whyChain", "whys", request.position, "evidence"],
      held: held.evidence,
      given: given.evidence,
    }),
});

const WHY_CHAIN_TABLE: FieldTable<WhyChain> = {
  whys: ({ held, given }) =>
    held.whys.flatMap((heldWhy, position) => {
      const givenWhy = given.whys[position];
      return givenWhy === undefined
        ? [{ path: ["whyChain", "whys", position], role: "kept" }]
        : mapTableToChangedFields({
            table: createWhyTable({ position }),
            compared: { held: heldWhy, given: givenWhy },
          });
    }),
  rootCause: ({ held, given }) =>
    mapTextsToChangedFields({
      role: "kept",
      path: ["whyChain", "rootCause"],
      held: held.rootCause,
      given: given.rootCause,
    }),
  rootEvidence: ({ held, given }) =>
    mapTextsToChangedFields({
      role: "repointable",
      path: ["whyChain", "rootEvidence"],
      held: held.rootEvidence,
      given: given.rootEvidence,
    }),
  readback: ({ held, given }) =>
    mapTextsToChangedFields({
      role: "kept",
      path: ["whyChain", "readback"],
      held: held.readback,
      given: given.readback,
    }),
  owner: ({ held, given }) =>
    mapTextsToChangedFields({
      role: "kept",
      path: ["whyChain", "owner"],
      held: held.owner,
      given: given.owner,
    }),
};

const mapOwingToStated = (request: { readonly owing: Owing }): StatedOwing => {
  const { owing } = request;
  if (owing.matches === "the-catalogue") {
    return { case: owing.case.name, owes: owing.owes.name };
  }
  switch (owing.note.kind) {
    case "unknown-case":
      return { case: owing.note.case, owes: owing.note.owes };
    case "owes-not-owed":
      return { case: owing.note.case.name, owes: owing.note.owes };
  }
};

const mapOwingsToChangedFields = (request: Compared<Owing>): readonly ChangedField[] => {
  const held = mapOwingToStated({ owing: request.held });
  const given = mapOwingToStated({ owing: request.given });
  return [
    ...mapTextsToChangedFields({
      role: "kept",
      path: ["case"],
      held: held.case,
      given: given.case,
    }),
    ...mapTextsToChangedFields({
      role: "kept",
      path: ["owes"],
      held: held.owes,
      given: given.owes,
    }),
  ];
};

const STATED_HOLDING_TABLE: FieldTable<StatedHolding> = {
  held: STATED_ON_BOTH,
  binding: MATCHED_BY_IDENTITY,
  owing: ({ held, given }) => mapOwingsToChangedFields({ held: held.owing, given: given.owing }),
  whyChain: ({ held, given }) =>
    mapTableToChangedFields({
      table: WHY_CHAIN_TABLE,
      compared: { held: held.whyChain, given: given.whyChain },
    }),
};

export const mapHoldingsToChangedFields = (
  request: Compared<StatedHolding>,
): readonly ChangedField[] =>
  mapTableToChangedFields({ table: STATED_HOLDING_TABLE, compared: request });

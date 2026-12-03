import type { TouchedSet } from "../../repository/touched-set.ts";
import type { AnsweredFinding, HeldException } from "../answering/answering.ts";
import type { Debt, PlacedRecord, RecordPlace } from "../hone-records/hone-record.ts";

export type RecountedDebt = {
  readonly place: RecordPlace;
  readonly debt: Debt;
  readonly findings: number;
};

type CreditedDebt = { readonly place: RecordPlace; readonly debt: Debt };

const mapPlaceToKey = (place: RecordPlace): string => `${place.file}\n${place.index}`;

const mapPlacedToCreditedDebt = (placed: PlacedRecord): readonly CreditedDebt[] =>
  placed.record.kind === "debt" ? [{ place: placed.place, debt: placed.record }] : [];

const isUntouched = (request: { readonly touched: TouchedSet; readonly debt: Debt }): boolean => {
  const { touched } = request;
  return (
    (touched.measured === "yes" || touched.measured === "pinned-ancestor") &&
    !touched.paths.has(request.debt.file)
  );
};

const createRecount = (request: {
  readonly credited: CreditedDebt;
  readonly findings: number;
  readonly touched: TouchedSet;
}): readonly RecountedDebt[] => {
  const { credited, findings } = request;
  const recorded = credited.debt.findings;
  if (recorded === undefined) {
    return isUntouched({ touched: request.touched, debt: credited.debt })
      ? [{ ...credited, findings }]
      : [];
  }
  return findings < recorded ? [{ ...credited, findings }] : [];
};

export const createRecountedDebt = (request: {
  readonly answered: readonly AnsweredFinding[];
  readonly held: readonly HeldException[];
  readonly touched: TouchedSet;
}): readonly RecountedDebt[] => {
  const answering = request.answered.flatMap(({ by }) => by.flatMap(mapPlacedToCreditedDebt));
  const holding = request.held.flatMap(({ by }) => by.flatMap(mapPlacedToCreditedDebt));
  const counted = Map.groupBy(answering, ({ place }) => mapPlaceToKey(place));
  const credited = new Map(
    [...answering, ...holding].map((entry) => [mapPlaceToKey(entry.place), entry]),
  );
  return [...credited.entries()].flatMap(([key, entry]) =>
    createRecount({
      credited: entry,
      findings: counted.get(key)?.length ?? 0,
      touched: request.touched,
    }),
  );
};

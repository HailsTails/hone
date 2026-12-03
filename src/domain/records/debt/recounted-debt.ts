import type { TouchedSet } from "../../repository/touched-set.ts";
import type { AnsweredFinding, HeldException } from "../answering/answering.ts";
import type { Debt, PlacedRecord, RecordPlace, Stated } from "../hone-records/hone-record.ts";

export type StatedDebt = Debt & { readonly holding: Stated };

export type RecountedDebt = {
  readonly place: RecordPlace;
  readonly debt: StatedDebt;
  readonly findings: number;
};

type CreditedDebt = { readonly place: RecordPlace; readonly debt: StatedDebt };

const mapPlaceToKey = (place: RecordPlace): string => `${place.file}\n${place.index}`;

const mapPlacedToCreditedDebt = ({ place, record }: PlacedRecord): readonly CreditedDebt[] => {
  if (record.kind !== "debt") return [];
  const { holding } = record;
  return holding.held === "stated" ? [{ place, debt: { ...record, holding } }] : [];
};

const mapDebtToTouch = (request: {
  readonly touched: TouchedSet;
  readonly debt: Debt;
}): "touched" | "untouched" | "unmeasured" => {
  const { touched } = request;
  if (touched.measured === "no" || touched.measured === "elsewhere") return "unmeasured";
  return touched.paths.has(request.debt.file) ? "touched" : "untouched";
};

const createRecount = (request: {
  readonly credited: CreditedDebt;
  readonly findings: number;
  readonly touched: TouchedSet;
}): readonly RecountedDebt[] => {
  const { credited, findings } = request;
  const recorded = credited.debt.findings;
  if (recorded === undefined) {
    return mapDebtToTouch({ touched: request.touched, debt: credited.debt }) === "untouched"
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

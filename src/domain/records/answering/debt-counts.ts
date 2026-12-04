import { gatheredOutcomes } from "../../gathered-outcomes.ts";
import { checkAddressTextOf } from "../../language-layer/check-address-text.ts";
import type { RuleContent, SymptomUnheld } from "../../language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../language-layer/symptom-catalogue.ts";
import type { Result } from "../../result.ts";
import type { PlacedRecord, RecordPlace, StatedDebt } from "../hone-records/hone-record.ts";
import { type MeasurementIndex, measurementOf } from "../measurement/measured-at.ts";
import { type FindingCounts, mapPlacesToFindingCount } from "./finding-counts.ts";
import { placesReachedBy } from "./record-reach.ts";

export type DebtCount = {
  readonly place: RecordPlace;
  readonly debt: StatedDebt;
  readonly answered: number;
};

export type OverCountedDebt = DebtCount & {
  readonly reason: "over-counted";
  readonly recorded: number;
};

type CreditedDebt = { readonly place: RecordPlace; readonly debt: StatedDebt };

const mapPlacedToStatedDebt = ({ place, record }: PlacedRecord): readonly CreditedDebt[] => {
  if (record.kind !== "debt") return [];
  const { holding } = record;
  return holding.held === "stated" ? [{ place, debt: { ...record, holding } }] : [];
};

const createDebtCount = (request: {
  readonly credited: CreditedDebt;
  readonly catalogue: SymptomCatalogue;
  readonly content: Pick<RuleContent<"recipes">, "symptoms">;
  readonly measurements: MeasurementIndex;
  readonly counts: FindingCounts;
}): Result<readonly DebtCount[], SymptomUnheld> => {
  const { credited, measurements } = request;
  const reached = placesReachedBy({ ...request, record: credited.debt });
  if (reached.outcome === "failed") return reached;
  const measured = reached.value.every(
    (place) => measurementOf({ measurements, reached: place }) === "measured",
  );
  if (reached.value.length === 0 || !measured) return { outcome: "ok", value: [] };
  const answered = mapPlacesToFindingCount({
    counts: request.counts,
    places: reached.value.map(({ check, file }) => ({
      check: checkAddressTextOf({ check }),
      file,
    })),
  });
  return { outcome: "ok", value: [{ ...credited, answered }] };
};

export const createDebtCounts = (request: {
  readonly credited: readonly PlacedRecord[];
  readonly catalogue: SymptomCatalogue;
  readonly content: Pick<RuleContent<"recipes">, "symptoms">;
  readonly measurements: MeasurementIndex;
  readonly counts: FindingCounts;
}): Result<readonly DebtCount[], SymptomUnheld> =>
  gatheredOutcomes({
    outcomes: request.credited
      .flatMap(mapPlacedToStatedDebt)
      .map((credited) => createDebtCount({ ...request, credited })),
  });

export const mapDebtCountsToOverCounted = (request: {
  readonly counts: readonly DebtCount[];
}): readonly OverCountedDebt[] =>
  request.counts.flatMap((count) => {
    const recorded = count.debt.findings;
    return recorded !== undefined && count.answered < recorded
      ? [{ ...count, reason: "over-counted", recorded }]
      : [];
  });

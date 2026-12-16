import type { Debt, PlacedRecord, RecordPlace } from "./hone-record.ts";

export type DebtHolding = "holds-debt" | "holds-none";

export type PlacedDebt = { readonly place: RecordPlace; readonly debt: Debt };

export const mapPlacedRecordToDebt = ({ place, record }: PlacedRecord): PlacedDebt | undefined =>
  record.kind === "debt" ? { place, debt: record } : undefined;

export const mapPlacedRecordsToDebts = (records: readonly PlacedRecord[]): readonly PlacedDebt[] =>
  records.flatMap((placed) => {
    const debt = mapPlacedRecordToDebt(placed);
    return debt === undefined ? [] : [debt];
  });

export const mapPlacedRecordsToDebtHolding = (records: readonly PlacedRecord[]): DebtHolding =>
  records.some((placed) => mapPlacedRecordToDebt(placed) !== undefined)
    ? "holds-debt"
    : "holds-none";

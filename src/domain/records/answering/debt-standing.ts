import type { HoneRecord, PlacedRecord } from "../hone-records/hone-record.ts";

export type DebtStanding = "answers-in-debts-place" | "answers-beside-debt";

export const mapRecordToDebtStanding = (request: { readonly record: HoneRecord }): DebtStanding => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
      return "answers-beside-debt";
    case "deviation":
    case "dependency-record":
      return "answers-in-debts-place";
    case "authorised-location":
      return record.holding.held === "carried" && record.holding.standing.judgement === "unjudged"
        ? "answers-beside-debt"
        : "answers-in-debts-place";
  }
};

export const mapRecordsToDebtStanding = (request: {
  readonly records: readonly PlacedRecord[];
}): DebtStanding =>
  request.records.some(
    ({ record }) => mapRecordToDebtStanding({ record }) === "answers-in-debts-place",
  )
    ? "answers-in-debts-place"
    : "answers-beside-debt";

export const mapAnsweredToObservedDebt = <
  Answered extends { readonly by: readonly PlacedRecord[] },
>(request: {
  readonly answered: readonly Answered[];
}): readonly Answered[] =>
  request.answered.filter(
    ({ by }) => mapRecordsToDebtStanding({ records: by }) === "answers-beside-debt",
  );

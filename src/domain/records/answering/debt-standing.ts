import type { HoneRecord, PlacedRecord } from "../hone-records/hone-record.ts";

export type DebtStanding = "answers-in-debts-place" | "answers-beside-debt";

export const mapRecordToDebtStanding = (request: { readonly record: HoneRecord }): DebtStanding => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
    case "dependency-record":
      return "answers-beside-debt";
    case "deviation":
      return "answers-in-debts-place";
    case "authorised-location":
      return record.holding.held === "carried" && record.holding.standing.judgement === "unjudged"
        ? "answers-beside-debt"
        : "answers-in-debts-place";
  }
};

export const filterUnheldDebt = <
  Answered extends { readonly by: readonly PlacedRecord[] },
>(request: {
  readonly answered: readonly Answered[];
}): readonly Answered[] =>
  request.answered.filter(({ by }) =>
    by.every(
      ({ record }) =>
        record.kind !== "debt" && mapRecordToDebtStanding({ record }) === "answers-beside-debt",
    ),
  );

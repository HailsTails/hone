import type { BaseRevisionAvailability } from "../../repository/base-revision-availability.ts";
import { mapTouchedSetToBaseJudgement, type TouchedSet } from "../../repository/touched-set.ts";
import { mapPlacedRecordsToCarriedListings } from "../hone-records/carried-listings.ts";
import type { BaseMeasurement, PlacedRecord } from "../hone-records/hone-record.ts";
import { mapPlacedRecordsToDebtHolding } from "../hone-records/placed-debt.ts";

export type RecordsUnmeasured = {
  readonly kind: "forfeiture-unmeasured" | "import-unmeasured";
  readonly base: BaseRevisionAvailability;
};

export const createUnmeasuredForfeitures = (request: {
  readonly records: readonly PlacedRecord[];
  readonly touched: TouchedSet;
}): readonly RecordsUnmeasured[] =>
  request.touched.measured === "no" &&
  mapPlacedRecordsToDebtHolding(request.records) === "holds-debt"
    ? [{ kind: "forfeiture-unmeasured", base: request.touched.base }]
    : [];

export type CarriedJudgement =
  | { readonly judgement: "nothing-carried" }
  | { readonly judgement: "judged" }
  | { readonly judgement: "unmeasured"; readonly base: BaseRevisionAvailability }
  | { readonly judgement: "left-elsewhere"; readonly carried: number };

export const createCarriedJudgement = (request: {
  readonly records: readonly PlacedRecord[];
  readonly base: BaseMeasurement;
  readonly touched: TouchedSet;
}): CarriedJudgement => {
  const carried = mapPlacedRecordsToCarriedListings({ records: request.records }).length;
  if (carried === 0) {
    return { judgement: "nothing-carried" };
  }
  if (request.base.measured !== "no") {
    return { judgement: "judged" };
  }
  const leftToAnotherRun =
    request.base.base.state === "not-given" &&
    mapTouchedSetToBaseJudgement(request) === "left-to-another-run";
  return leftToAnotherRun
    ? { judgement: "left-elsewhere", carried }
    : { judgement: "unmeasured", base: request.base.base };
};

export const unmeasuredCarriedRecords = (request: {
  readonly records: readonly PlacedRecord[];
  readonly base: BaseMeasurement;
  readonly touched: TouchedSet;
}): readonly RecordsUnmeasured[] => {
  const judgement = createCarriedJudgement(request);
  return judgement.judgement === "unmeasured"
    ? [{ kind: "import-unmeasured", base: judgement.base }]
    : [];
};

import type { CarriedListing, HoneRecord, PlacedRecord } from "./hone-record.ts";

const mapRecordToCarriedHoldings = (request: {
  readonly record: HoneRecord;
}): readonly Omit<CarriedListing, "place">[] => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
    case "authorised-location":
      return record.holding.held === "carried"
        ? [{ lacks: record.holding.lacks, standing: record.holding.standing }]
        : [];
    case "deviation":
    case "dependency-record":
      return [];
  }
};

export const mapPlacedRecordsToCarriedListings = (request: {
  readonly records: readonly PlacedRecord[];
}): readonly CarriedListing[] =>
  request.records.flatMap(({ place, record }) =>
    mapRecordToCarriedHoldings({ record }).map((carried) => ({ place, ...carried })),
  );

import type { CheckMeasurement } from "../../runner/check-observations.ts";
import { mapPairToKey } from "../../runner/measurement-key.ts";

export type FindingCounts = ReadonlyMap<string, number>;

export const createFindingCounts = (request: {
  readonly findings: readonly CheckMeasurement[];
}): FindingCounts =>
  new Map(
    [...Map.groupBy(request.findings, mapPairToKey)].map(([key, found]) => [key, found.length]),
  );

export const mapPlacesToFindingCount = (request: {
  readonly counts: FindingCounts;
  readonly places: readonly CheckMeasurement[];
}): number =>
  [...new Set(request.places.map(mapPairToKey))].reduce(
    (total, key) => total + (request.counts.get(key) ?? 0),
    0,
  );

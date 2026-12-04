import type { CheckMeasurement } from "../../runner/check-observations.ts";

export type FindingCounts = ReadonlyMap<string, number>;

export const mapPairToKey = ({ check, file }: CheckMeasurement): string => `${check}:${file}`;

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

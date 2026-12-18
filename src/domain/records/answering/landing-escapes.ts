import { basePathOf, type RenamedPaths } from "../../repository/renamed-path.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type {
  BoundCheckMeasurement,
  BoundCheckException,
} from "../../runner/check-observations.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { mapPlacedRecordsToDebts } from "../hone-records/placed-debt.ts";
import { mapDebtToCountedPlace, mapOwnedPairToKey } from "./check-totals.ts";
import { filterFileWideExceptions } from "./file-wide-exceptions.ts";

export type LandingPair = BoundCheckMeasurement & { readonly landingFile: RepoPath };

export type LandingEscape = BoundCheckMeasurement & { readonly landing: "file-wide" | "unread" };

export const createLandingPairs = (request: {
  readonly records: readonly PlacedRecord[];
  readonly changed: ReadonlySet<RepoPath>;
  readonly renamed: RenamedPaths;
}): readonly LandingPair[] => [
  ...new Map(
    mapPlacedRecordsToDebts(request.records)
      .flatMap(({ debt }) => mapDebtToCountedPlace(debt))
      .filter(({ file }) => request.changed.has(file))
      .map(({ check, file, ruleSet }): [string, LandingPair] => [
        mapOwnedPairToKey({ check, file, ruleSet }),
        {
          check,
          file,
          ruleSet,
          landingFile: basePathOf({ file, basePathOfRenamed: request.renamed }),
        },
      ]),
  ).values(),
];

export const createBaselinedPairs = (request: {
  readonly landing: readonly LandingEscape[];
  readonly exceptions: readonly BoundCheckException[];
}): readonly BoundCheckMeasurement[] => {
  const fileWideAtHead = new Set(
    filterFileWideExceptions(request.exceptions).map(mapOwnedPairToKey),
  );
  return request.landing
    .filter(({ landing }) => landing === "file-wide")
    .filter((pair) => !fileWideAtHead.has(mapOwnedPairToKey(pair)))
    .map(({ check, file, ruleSet }) => ({ check, file, ruleSet }));
};

import { basePathOf, type RenamedPaths } from "../../repository/renamed-path.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { CheckMeasurement, CheckNativeException } from "../../runner/check-observations.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { mapDebtToCountedPlace } from "./check-totals.ts";
import { mapPairToKey } from "./finding-counts.ts";

export type LandingPair = CheckMeasurement & { readonly landingFile: RepoPath };

export type LandingEscape = CheckMeasurement & { readonly landing: "file-wide" | "unread" };

export const createLandingPairs = (request: {
  readonly records: readonly PlacedRecord[];
  readonly changed: ReadonlySet<RepoPath>;
  readonly renamed: RenamedPaths;
}): readonly LandingPair[] => [
  ...new Map(
    request.records
      .flatMap(({ record }) => (record.kind === "debt" ? mapDebtToCountedPlace(record) : []))
      .filter(({ file }) => request.changed.has(file))
      .map(({ check, file }): [string, LandingPair] => [
        mapPairToKey({ check, file }),
        { check, file, landingFile: basePathOf({ file, basePathOfRenamed: request.renamed }) },
      ]),
  ).values(),
];

export const createBaselinedPairs = (request: {
  readonly landing: readonly LandingEscape[];
  readonly exceptions: readonly CheckNativeException[];
}): readonly CheckMeasurement[] => {
  const fileWideAtHead = new Set(
    request.exceptions
      .flatMap((exception) =>
        exception.kind === "inline-disable" && exception.extent === "to-end-of-file"
          ? [exception]
          : [],
      )
      .map(mapPairToKey),
  );
  return request.landing
    .filter(({ landing }) => landing === "file-wide")
    .filter((pair) => !fileWideAtHead.has(mapPairToKey(pair)))
    .map(({ check, file }) => ({ check, file }));
};

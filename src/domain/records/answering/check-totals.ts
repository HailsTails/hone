import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import { checkAddressOf } from "../../language-layer/check-address.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import { codePointOrder } from "../code-point-order.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import { createFindingCounts, mapPlacesToFindingCount } from "./finding-counts.ts";

export type CountedPlace = CheckMeasurement & { readonly findings: number | undefined };

export type CheckTotal = {
  readonly check: CheckAddressText;
  readonly landing: number | undefined;
  readonly observed: number;
  readonly files: readonly RepoPath[];
};

export type TotalStanding =
  | { readonly standing: "within" }
  | { readonly standing: "unknown" }
  | { readonly standing: "increased"; readonly landing: number };

export const mapTotalToStanding = (
  total: Pick<CheckTotal, "landing" | "observed">,
): TotalStanding => {
  const { landing } = total;
  if (landing === undefined) return { standing: "unknown" };
  return total.observed > landing ? { standing: "increased", landing } : { standing: "within" };
};

export const mapDebtToCountedPlace = (debt: Debt): readonly CountedPlace[] =>
  debt.reach.reaches === "one-check"
    ? [
        {
          check: checkAddressOf({ check: debt.reach.check }),
          file: debt.file,
          findings: debt.findings,
        },
      ]
    : [];

const createLandingTotal = (places: readonly CountedPlace[]): number | undefined =>
  places.reduce<number | undefined>(
    (total, { findings }) =>
      total === undefined || findings === undefined ? undefined : total + findings,
    0,
  );

export const createCheckTotals = (request: {
  readonly landing: readonly Debt[];
  readonly observed: readonly CheckMeasurement[];
  readonly changed: ReadonlySet<RepoPath>;
}): readonly CheckTotal[] => {
  const { changed } = request;
  const landing = Map.groupBy(
    request.landing.flatMap(mapDebtToCountedPlace).filter(({ file }) => changed.has(file)),
    ({ check }) => check,
  );
  const changedFindings = request.observed.filter(({ file }) => changed.has(file));
  const counts = createFindingCounts({ findings: changedFindings });
  const observed = Map.groupBy(changedFindings, ({ check }) => check);
  return [...new Set([...landing.keys(), ...observed.keys()])]
    .toSorted((left, right) => codePointOrder({ left, right }))
    .map((check) => {
      const files = [...new Set((observed.get(check) ?? []).map(({ file }) => file))].toSorted(
        (left, right) => codePointOrder({ left, right }),
      );
      return {
        check,
        landing: createLandingTotal(landing.get(check) ?? []),
        observed: mapPlacesToFindingCount({
          counts,
          places: files.map((file) => ({ check, file })),
        }),
        files,
      };
    });
};

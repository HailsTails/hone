import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import { checkAddressOf } from "../../language-layer/check-address.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { CheckMeasurement } from "../../runner/check-observations.ts";
import { codePointOrder } from "../code-point-order.ts";
import type { Debt } from "../hone-records/hone-record.ts";
import { mapPairToKey } from "./finding-counts.ts";

export type CountedPlace = CheckMeasurement & Pick<Debt, "findings" | "held">;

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

export type IncreasedTotal = {
  readonly check: CheckAddressText;
  readonly files: readonly RepoPath[];
  readonly ceiling: number;
  readonly observed: number;
};

export const mapTotalsToIncreased = (totals: readonly CheckTotal[]): readonly IncreasedTotal[] =>
  totals.flatMap((total) => {
    const judged = mapTotalToStanding(total);
    return judged.standing === "increased"
      ? [
          {
            check: total.check,
            files: total.files,
            ceiling: judged.landing,
            observed: total.observed,
          },
        ]
      : [];
  });

export const mapDebtToCountedPlace = (debt: Debt): readonly CountedPlace[] =>
  debt.reach.reaches === "one-check"
    ? [
        {
          check: checkAddressOf({ check: debt.reach.check }),
          file: debt.file,
          findings: debt.findings,
          held: debt.held,
        },
      ]
    : [];

const createLandingTotal = (places: readonly CountedPlace[]): number | undefined =>
  places.reduce<number | undefined>(
    (total, { findings }) =>
      total === undefined || findings === undefined ? undefined : total + findings,
    0,
  );

const filterComparedPairs = <Pair extends CheckMeasurement>(request: {
  readonly pairs: readonly Pair[];
  readonly changed: ReadonlySet<RepoPath>;
  readonly baselined: ReadonlySet<string>;
}): readonly Pair[] =>
  request.pairs.filter(
    (pair) => request.changed.has(pair.file) && !request.baselined.has(mapPairToKey(pair)),
  );

export const createCheckTotals = (request: {
  readonly landing: readonly Debt[];
  readonly observed: readonly CheckMeasurement[];
  readonly changed: ReadonlySet<RepoPath>;
  readonly baselined: readonly CheckMeasurement[];
}): readonly CheckTotal[] => {
  const { changed } = request;
  const baselined = new Set(request.baselined.map(mapPairToKey));
  const landing = Map.groupBy(
    filterComparedPairs({
      pairs: request.landing.flatMap(mapDebtToCountedPlace),
      changed,
      baselined,
    }),
    ({ check }) => check,
  );
  const observed = Map.groupBy(
    filterComparedPairs({ pairs: request.observed, changed, baselined }),
    ({ check }) => check,
  );
  return [...new Set([...landing.keys(), ...observed.keys()])]
    .toSorted((left, right) => codePointOrder({ left, right }))
    .map((check) => {
      const found = observed.get(check) ?? [];
      return {
        check,
        landing: createLandingTotal(landing.get(check) ?? []),
        observed: found.length,
        files: [...new Set(found.map(({ file }) => file))].toSorted((left, right) =>
          codePointOrder({ left, right }),
        ),
      };
    });
};

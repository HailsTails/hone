import { compareCodeUnits } from "../../code-unit-order.ts";
import { mapCheckToAddressText } from "../../language-layer/check-address-text.ts";
import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import { qualifiedAddressOf } from "../../language-layer/check-address.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { BoundCheckMeasurement, CheckMeasurement } from "../../runner/check-observations.ts";
import { mapPairToKey } from "../../runner/measurement-key.ts";
import type { Debt } from "../hone-records/hone-record.ts";

export type CountedPlace = BoundCheckMeasurement & Pick<Debt, "findings">;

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
          ruleSet: debt.reach.check.symptom.ruleSet,
          check: mapCheckToAddressText({ check: debt.reach.check }),
          file: debt.file,
          ...(debt.findings === undefined ? {} : { findings: debt.findings }),
        },
      ]
    : [];

const createLandingTotal = (places: readonly CountedPlace[]): number | undefined =>
  places.reduce<number | undefined>(
    (total, { findings }) =>
      total === undefined || findings === undefined ? undefined : total + findings,
    0,
  );

export const mapOwnedCheckToAddress = ({
  check,
  ruleSet,
}: Pick<BoundCheckMeasurement, "check" | "ruleSet">): CheckAddressText =>
  qualifiedAddressOf({ ruleSet, address: check });

export const mapOwnedPairToMeasurement = (pair: BoundCheckMeasurement): CheckMeasurement => ({
  check: mapOwnedCheckToAddress(pair),
  file: pair.file,
});

export const mapOwnedPairToKey = (pair: BoundCheckMeasurement): string =>
  mapPairToKey(mapOwnedPairToMeasurement(pair));

const filterComparedPairs = <Pair extends BoundCheckMeasurement>(request: {
  readonly pairs: readonly Pair[];
  readonly changed: ReadonlySet<RepoPath>;
  readonly baselined: ReadonlySet<string>;
}): readonly Pair[] =>
  request.pairs.filter(
    (pair) => request.changed.has(pair.file) && !request.baselined.has(mapOwnedPairToKey(pair)),
  );

export const createCheckTotals = (request: {
  readonly landing: readonly Debt[];
  readonly observed: readonly BoundCheckMeasurement[];
  readonly changed: ReadonlySet<RepoPath>;
  readonly baselined: readonly BoundCheckMeasurement[];
}): readonly CheckTotal[] => {
  const { changed } = request;
  const baselined = new Set(request.baselined.map(mapOwnedPairToKey));
  const landing = Map.groupBy(
    filterComparedPairs({
      pairs: request.landing.flatMap(mapDebtToCountedPlace),
      changed,
      baselined,
    }),
    mapOwnedCheckToAddress,
  );
  const observed = Map.groupBy(
    filterComparedPairs({ pairs: request.observed, changed, baselined }),
    mapOwnedCheckToAddress,
  );
  return [...new Set([...landing.keys(), ...observed.keys()])]
    .toSorted((left, right) => compareCodeUnits({ left, right }))
    .map((check) => {
      const found = observed.get(check) ?? [];
      return {
        check,
        landing: createLandingTotal(landing.get(check) ?? []),
        observed: found.length,
        files: [...new Set(found.map(({ file }) => file))].toSorted((left, right) =>
          compareCodeUnits({ left, right }),
        ),
      };
    });
};

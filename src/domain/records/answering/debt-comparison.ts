import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import { repoPathOf } from "../../repository/repo-path-of.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { OwnedName } from "../../rule-set/rule-set-identity.ts";
import type { CheckMeasurement, CheckNativeException } from "../../runner/check-observations.ts";
import { SETTINGS_FILE_NAME } from "../../settings/settings-file.ts";
import type { Debt, RecordsReading } from "../hone-records/hone-record.ts";
import { type CheckTotal, type CountedPlace, mapDebtToCountedPlace } from "./check-totals.ts";

type ComparisonScope =
  | "base-unavailable"
  | "base-refused"
  | "settings-changed"
  | "projection-unmeasured"
  | "no-checks"
  | "external-checks";

type PairProblem = "base-count-missing" | "head-record-changed" | "unmeasured" | "suppressed";

export type DebtComparisonIssue =
  | { readonly kind: ComparisonScope }
  | { readonly kind: "coverage-unavailable"; readonly engines: readonly EngineId[] }
  | { readonly kind: "whole-symptom"; readonly file: RepoPath; readonly symptom: string }
  | (CheckMeasurement & { readonly kind: PairProblem })
  | {
      readonly kind: "increased";
      readonly check: CheckAddressText;
      readonly files: readonly RepoPath[];
      readonly ceiling: number;
      readonly observed: number;
    };

export type DebtComparison = {
  readonly revision: string | undefined;
  readonly issues: readonly DebtComparisonIssue[];
};

type ScopedComparison = {
  readonly kind: "scoped";
  readonly pairs: readonly CheckMeasurement[];
  readonly inapplicable: readonly CheckMeasurement[];
};

type ComparisonCoverage =
  | ScopedComparison
  | { readonly kind: "scope-unavailable"; readonly engines: readonly EngineId[] };

export type DebtComparisonEvidence = Pick<RecordsReading, "base"> & {
  readonly ruleSets: readonly OwnedName["ruleSet"][];
  readonly coverage: ComparisonCoverage;
  readonly measured: readonly CheckMeasurement[];
  readonly exceptions: readonly CheckNativeException[];
  readonly projection: "current" | "unmeasured";
  readonly changed: ReadonlySet<RepoPath>;
};

type Comparing = DebtComparisonEvidence &
  Pick<RecordsReading, "records"> & {
    readonly touched: TouchedSet;
    readonly findings: readonly CheckMeasurement[];
    readonly debtFindings: readonly CheckMeasurement[];
    readonly totals: readonly CheckTotal[];
  };

type PairCoverage = "suppressed" | "unmeasured" | "inapplicable" | "measured";

type PairReading = {
  readonly counted: ReadonlyMap<string, CountedPlace>;
  readonly answered: ReadonlyMap<string, number>;
  readonly measured: ReadonlySet<string>;
  readonly inapplicable: ReadonlySet<string>;
  readonly found: ReadonlySet<string>;
  readonly suppressed: ReadonlySet<string>;
  readonly suppressedChecks: ReadonlySet<CheckAddressText>;
  readonly changed: ReadonlySet<RepoPath>;
};

const mapPairToKey = ({ check, file }: CheckMeasurement): string => `${check}:${file}`;

const readPairCoverage = (request: {
  readonly pair: CheckMeasurement;
  readonly reading: PairReading;
}): PairCoverage => {
  const { pair, reading } = request;
  const address = mapPairToKey(pair);
  if (reading.suppressed.has(address) || reading.suppressedChecks.has(pair.check)) {
    return "suppressed";
  }
  if (reading.inapplicable.has(address)) {
    return reading.found.has(address) || reading.measured.has(address)
      ? "unmeasured"
      : "inapplicable";
  }
  return reading.measured.has(address) ? "measured" : "unmeasured";
};

const listWholeSymptomDebt = (debt: Debt): readonly DebtComparisonIssue[] =>
  debt.reach.reaches === "whole-symptom"
    ? [{ kind: "whole-symptom", file: debt.file, symptom: debt.symptom.name }]
    : [];

const compareChangedPair = (request: {
  readonly pair: CheckMeasurement;
  readonly reading: PairReading;
}): readonly DebtComparisonIssue[] => {
  const { pair, reading } = request;
  const coverage = readPairCoverage(request);
  if (coverage === "suppressed") return [{ ...pair, kind: "suppressed" }];
  const recorded = reading.counted.get(mapPairToKey(pair));
  if (recorded !== undefined && recorded.findings === undefined) {
    return [{ ...pair, kind: "base-count-missing" }];
  }
  return coverage === "unmeasured" ? [{ ...pair, kind: "unmeasured" }] : [];
};

const compareHeadCount = (request: {
  readonly place: CountedPlace;
  readonly reading: PairReading;
}): readonly DebtComparisonIssue[] => {
  const { place, reading } = request;
  const pair = { check: place.check, file: place.file };
  const address = mapPairToKey(pair);
  const landing = reading.counted.get(address);
  if (landing !== undefined && landing.findings === place.findings) return [];
  const coverage = readPairCoverage({ pair, reading });
  if (coverage === "suppressed" || coverage === "unmeasured") {
    return reading.changed.has(pair.file) ? [] : [{ ...pair, kind: coverage }];
  }
  return place.findings === (reading.answered.get(address) ?? 0)
    ? []
    : [{ ...pair, kind: "head-record-changed" }];
};

const compareCheckTotal = (total: CheckTotal): readonly DebtComparisonIssue[] =>
  total.landing !== undefined && total.observed > total.landing
    ? [
        {
          kind: "increased",
          check: total.check,
          files: total.files,
          ceiling: total.landing,
          observed: total.observed,
        },
      ]
    : [];

const compareMeasuredDebt = (
  request: Comparing & {
    readonly base: Extract<Comparing["base"], { readonly measured: "yes" }>;
    readonly coverage: ScopedComparison;
  },
): readonly DebtComparisonIssue[] => {
  const { changed } = request;
  const baseDebts = request.base.placements.flatMap(({ record }) =>
    record.kind === "debt" ? [record] : [],
  );
  const currentDebts = request.records.flatMap(({ record }) =>
    record.kind === "debt" ? [record] : [],
  );
  const basePlaces = baseDebts.flatMap(mapDebtToCountedPlace);
  const counted = new Map(basePlaces.map((pair) => [mapPairToKey(pair), pair]));
  if (counted.size !== basePlaces.length) return [{ kind: "base-refused" }];
  const headPlaces = currentDebts.flatMap(mapDebtToCountedPlace);
  const exceptionPlaces = request.exceptions.flatMap((exception) =>
    "file" in exception ? [exception] : [],
  );
  const compared = new Map(
    [
      ...basePlaces,
      ...headPlaces,
      ...request.findings,
      ...request.coverage.pairs,
      ...exceptionPlaces,
    ]
      .filter(({ file }) => changed.has(file))
      .map(({ check, file }) => {
        const pair = { check, file };
        return [mapPairToKey(pair), pair];
      }),
  );
  const reading: PairReading = {
    counted,
    answered: new Map(
      [...Map.groupBy(request.debtFindings, mapPairToKey)].map(([address, found]) => [
        address,
        found.length,
      ]),
    ),
    measured: new Set(request.measured.map(mapPairToKey)),
    inapplicable: new Set(request.coverage.inapplicable.map(mapPairToKey)),
    found: new Set(request.findings.map(mapPairToKey)),
    suppressed: new Set(exceptionPlaces.map(mapPairToKey)),
    suppressedChecks: new Set(
      request.exceptions.flatMap((exception) => ("file" in exception ? [] : [exception.check])),
    ),
    changed,
  };
  return [
    ...baseDebts.flatMap(listWholeSymptomDebt),
    ...currentDebts.flatMap(listWholeSymptomDebt),
    ...headPlaces.flatMap((place) => compareHeadCount({ place, reading })),
    ...[...compared.values()].flatMap((pair) => compareChangedPair({ pair, reading })),
    ...request.totals.flatMap(compareCheckTotal),
  ];
};

export const compareDebt = (request: Comparing): DebtComparison => {
  const { base, touched } = request;
  if (touched.measured !== "pinned-ancestor") {
    const revision =
      touched.measured === "no" && touched.base.state === "git-failed"
        ? touched.base.revision
        : undefined;
    return { revision, issues: [{ kind: "base-unavailable" }] };
  }
  const revision = touched.landingRevision;
  if (base.measured === "no") return { revision, issues: [{ kind: "base-unavailable" }] };
  const issues: DebtComparisonIssue[] = [];
  if (touched.paths.has(repoPathOf(SETTINGS_FILE_NAME))) issues.push({ kind: "settings-changed" });
  if (request.projection === "unmeasured") issues.push({ kind: "projection-unmeasured" });
  if (request.ruleSets.length === 0) issues.push({ kind: "no-checks" });
  if (request.ruleSets.some((ruleSet) => typeof ruleSet === "object"))
    issues.push({ kind: "external-checks" });
  if (base.measured === "partial") {
    return { revision, issues: [{ kind: "base-refused" }, ...issues] };
  }
  const { coverage } = request;
  if (coverage.kind === "scope-unavailable") {
    return {
      revision,
      issues: [...issues, { kind: "coverage-unavailable", engines: coverage.engines }],
    };
  }
  return {
    revision,
    issues: issues.length === 0 ? compareMeasuredDebt({ ...request, base, coverage }) : issues,
  };
};

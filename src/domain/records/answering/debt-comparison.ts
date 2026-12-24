import type { CheckAddressText } from "../../language-layer/check-address-text.ts";
import {
  basePathOf,
  headPathByBasePathOf,
  type RenamedPaths,
} from "../../repository/renamed-path.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import { ownedNameText, sameOwnedName } from "../../rule-set/rule-set-identity.ts";
import type {
  BoundCheckException,
  BoundCheckMeasurement,
  CheckMeasurement,
} from "../../runner/check-observations.ts";
import type { Debt, RecordsReading } from "../hone-records/hone-record.ts";
import { mapPlacedRecordsToDebts } from "../hone-records/placed-debt.ts";
import {
  type CheckTotal,
  type CountedPlace,
  type IncreasedTotal,
  mapDebtToCountedPlace,
  mapOwnedCheckToAddress,
  mapOwnedPairToKey,
  mapOwnedPairToMeasurement,
  mapTotalsToIncreased,
} from "./check-totals.ts";
import { filterFileWideExceptions } from "./file-wide-exceptions.ts";
import { type FindingCounts, mapPlacesToFindingCount } from "./finding-counts.ts";
import type { LandingEscape } from "./landing-escapes.ts";

type ComparisonScope = "base-unavailable" | "base-refused" | "projection-unmeasured" | "no-checks";

type WholeSymptomHeld = "on-a-touched-file" | "added-or-changed";

type PairProblem = "base-count-missing" | "unmeasured" | "suppressed";

export type FileWideLanding = LandingEscape["landing"] | "not-file-wide";

export type DebtComparisonIssue =
  | { readonly kind: ComparisonScope }
  | { readonly kind: "coverage-unavailable"; readonly engines: readonly EngineId[] }
  | {
      readonly kind: "whole-symptom";
      readonly file: RepoPath;
      readonly symptom: string;
      readonly held: WholeSymptomHeld;
    }
  | (CheckMeasurement & { readonly kind: PairProblem })
  | (CheckMeasurement & {
      readonly kind: "file-wide-directive";
      readonly landing: FileWideLanding;
    })
  | (CheckMeasurement & {
      readonly kind: "head-record-changed";
      readonly recorded: number | undefined;
      readonly answered: number;
    })
  | (CheckMeasurement & {
      readonly kind: "baselined-under-counted";
      readonly recorded: number;
      readonly answered: number;
    })
  | (IncreasedTotal & { readonly kind: "increased" });

export type DebtComparison = {
  readonly revision: string | undefined;
  readonly issues: readonly DebtComparisonIssue[];
};

type ScopedComparison = {
  readonly kind: "scoped";
  readonly pairs: readonly BoundCheckMeasurement[];
  readonly inapplicable: readonly BoundCheckMeasurement[];
};

type ComparisonCoverage =
  | ScopedComparison
  | { readonly kind: "scope-unavailable"; readonly engines: readonly EngineId[] };

export type DebtComparisonEvidence = Pick<RecordsReading, "base"> & {
  readonly checks: readonly CheckAddressText[];
  readonly leftElsewhere?: readonly CheckAddressText[];
  readonly coverage: ComparisonCoverage;
  readonly measured: readonly BoundCheckMeasurement[];
  readonly exceptions: readonly BoundCheckException[];
  readonly landing: readonly LandingEscape[];
  readonly projection: "current" | "unmeasured";
  readonly changed: ReadonlySet<RepoPath>;
  readonly renamed: RenamedPaths;
};

type Comparing = DebtComparisonEvidence &
  Pick<RecordsReading, "records"> & {
    readonly touched: TouchedSet;
    readonly findings: readonly BoundCheckMeasurement[];
    readonly answered: FindingCounts;
    readonly totals: readonly CheckTotal[];
    readonly baselined: readonly BoundCheckMeasurement[];
  };

type PairCoverage =
  | "file-wide-directive"
  | "suppressed"
  | "unmeasured"
  | "inapplicable"
  | "measured";

type PairReading = {
  readonly counted: ReadonlyMap<string, CountedPlace>;
  readonly answered: FindingCounts;
  readonly measured: ReadonlySet<string>;
  readonly inapplicable: ReadonlySet<string>;
  readonly found: ReadonlySet<string>;
  readonly fileWide: ReadonlySet<string>;
  readonly fileWideAtLanding: ReadonlySet<string>;
  readonly baselined: ReadonlySet<string>;
  readonly unread: ReadonlySet<string>;
  readonly suppressed: ReadonlySet<string>;
  readonly suppressedChecks: ReadonlySet<CheckAddressText>;
  readonly changed: ReadonlySet<RepoPath>;
  readonly renamed: RenamedPaths;
};

const mapPairToCoverage = (request: {
  readonly pair: BoundCheckMeasurement;
  readonly reading: PairReading;
}): PairCoverage => {
  const { pair, reading } = request;
  const address = mapOwnedPairToKey(pair);
  if (reading.fileWide.has(address)) return "file-wide-directive";
  if (
    reading.unread.has(address) ||
    reading.suppressed.has(address) ||
    reading.suppressedChecks.has(mapOwnedCheckToAddress(pair))
  ) {
    return "suppressed";
  }
  if (reading.inapplicable.has(address)) {
    return reading.found.has(address) || reading.measured.has(address)
      ? "unmeasured"
      : "inapplicable";
  }
  return reading.measured.has(address) ? "measured" : "unmeasured";
};

const createFileWideDirectiveIssue = (request: {
  readonly pair: BoundCheckMeasurement;
  readonly reading: PairReading;
}): DebtComparisonIssue => {
  const { pair, reading } = request;
  const address = mapOwnedPairToKey(pair);
  const measurement = mapOwnedPairToMeasurement(pair);
  if (reading.fileWideAtLanding.has(address)) {
    return { ...measurement, kind: "file-wide-directive", landing: "file-wide" };
  }
  return {
    ...measurement,
    kind: "file-wide-directive",
    landing: reading.unread.has(address) ? "unread" : "not-file-wide",
  };
};

const createWholeSymptomIssue = (request: {
  readonly debt: Debt;
  readonly held: WholeSymptomHeld;
}): DebtComparisonIssue => ({
  kind: "whole-symptom",
  file: request.debt.file,
  symptom: ownedNameText(request.debt.symptom),
  held: request.held,
});

const mapHeadDebtToLanding = (request: {
  readonly landing: Debt;
  readonly head: Debt;
  readonly renamed: RenamedPaths;
}): "unchanged" | "added-or-changed" =>
  sameOwnedName({ left: request.landing.symptom, right: request.head.symptom }) === "same" &&
  request.landing.file ===
    basePathOf({ file: request.head.file, basePathOfRenamed: request.renamed }) &&
  request.landing.findings === request.head.findings
    ? "unchanged"
    : "added-or-changed";

const listWholeSymptomDebt = (request: {
  readonly baseDebts: readonly Debt[];
  readonly currentDebts: readonly Debt[];
  readonly touched: ReadonlySet<RepoPath>;
  readonly renamed: RenamedPaths;
}): readonly DebtComparisonIssue[] => {
  const landing = request.baseDebts.filter(({ reach }) => reach.reaches === "whole-symptom");
  const headPaths = headPathByBasePathOf({ renamed: request.renamed });
  return [
    ...landing
      .filter((debt) => request.touched.has(headPaths.get(debt.file) ?? debt.file))
      .map((debt) => createWholeSymptomIssue({ debt, held: "on-a-touched-file" })),
    ...request.currentDebts
      .filter(({ reach }) => reach.reaches === "whole-symptom")
      .filter((head) =>
        landing.every(
          (debt) =>
            mapHeadDebtToLanding({ landing: debt, head, renamed: request.renamed }) !== "unchanged",
        ),
      )
      .map((debt) => createWholeSymptomIssue({ debt, held: "added-or-changed" })),
  ];
};

const compareChangedPair = (request: {
  readonly pair: BoundCheckMeasurement;
  readonly reading: PairReading;
}): readonly DebtComparisonIssue[] => {
  const { pair, reading } = request;
  const coverage = mapPairToCoverage(request);
  if (coverage === "file-wide-directive") return [createFileWideDirectiveIssue(request)];
  if (coverage === "suppressed") return [{ ...mapOwnedPairToMeasurement(pair), kind: coverage }];
  const recorded = reading.counted.get(mapOwnedPairToKey(pair));
  if (recorded !== undefined && recorded.findings === undefined) {
    return [{ ...mapOwnedPairToMeasurement(pair), kind: "base-count-missing" }];
  }
  return coverage === "unmeasured"
    ? [{ ...mapOwnedPairToMeasurement(pair), kind: "unmeasured" }]
    : [];
};

const mapHeadCountToLanding = (request: {
  readonly place: CountedPlace;
  readonly landing: CountedPlace | undefined;
  readonly reading: PairReading;
}): "within" | "beyond" => {
  const { place, landing, reading } = request;
  if (landing?.findings === undefined || reading.baselined.has(mapOwnedPairToKey(place))) {
    return "within";
  }
  if (place.findings === undefined) return "beyond";
  return place.findings <= landing.findings || !reading.changed.has(place.file)
    ? "within"
    : "beyond";
};

const compareHeadCount = (request: {
  readonly place: CountedPlace;
  readonly reading: PairReading;
}): readonly DebtComparisonIssue[] => {
  const { place, reading } = request;
  const { check, file, ruleSet } = place;
  const pair = { check, file, ruleSet };
  const landing = reading.counted.get(
    mapOwnedPairToKey({
      ...pair,
      file: basePathOf({ file: place.file, basePathOfRenamed: reading.renamed }),
    }),
  );
  const answered = mapPlacesToFindingCount({ counts: reading.answered, places: [pair] });
  if (
    landing !== undefined &&
    landing.findings === place.findings &&
    (!reading.baselined.has(mapOwnedPairToKey(pair)) ||
      (landing.findings !== undefined && answered <= landing.findings))
  ) {
    return [];
  }
  const coverage = mapPairToCoverage({ pair, reading });
  if (
    coverage === "suppressed" ||
    coverage === "unmeasured" ||
    coverage === "file-wide-directive"
  ) {
    if (reading.changed.has(pair.file)) return [];
    return coverage === "file-wide-directive"
      ? [createFileWideDirectiveIssue({ pair, reading })]
      : [{ ...mapOwnedPairToMeasurement(pair), kind: coverage }];
  }
  if (
    place.findings === answered &&
    mapHeadCountToLanding({ place, landing, reading }) === "within"
  ) {
    return [];
  }
  const measurement = mapOwnedPairToMeasurement(pair);
  return reading.baselined.has(mapOwnedPairToKey(pair)) &&
    place.findings !== undefined &&
    place.findings < answered
    ? [{ ...measurement, kind: "baselined-under-counted", recorded: place.findings, answered }]
    : [{ ...measurement, kind: "head-record-changed", recorded: place.findings, answered }];
};

type MeasuredComparing = Comparing & {
  readonly base: Extract<Comparing["base"], { readonly measured: "yes" }>;
  readonly coverage: ScopedComparison;
  readonly touchedPaths: ReadonlySet<RepoPath>;
};

const createPairReading = (
  request: MeasuredComparing & { readonly counted: PairReading["counted"] },
): PairReading => ({
  counted: request.counted,
  answered: request.answered,
  measured: new Set(request.measured.map(mapOwnedPairToKey)),
  inapplicable: new Set(request.coverage.inapplicable.map(mapOwnedPairToKey)),
  found: new Set(request.findings.map(mapOwnedPairToKey)),
  fileWide: new Set(filterFileWideExceptions(request.exceptions).map(mapOwnedPairToKey)),
  fileWideAtLanding: new Set(
    request.landing.flatMap((pair) =>
      pair.landing === "file-wide" ? [mapOwnedPairToKey(pair)] : [],
    ),
  ),
  baselined: new Set(request.baselined.map(mapOwnedPairToKey)),
  unread: new Set(
    request.landing.flatMap((pair) => (pair.landing === "unread" ? [mapOwnedPairToKey(pair)] : [])),
  ),
  suppressed: new Set(
    request.exceptions
      .flatMap((exception) =>
        "file" in exception && exception.kind !== "inline-disable" ? [exception] : [],
      )
      .map(mapOwnedPairToKey),
  ),
  suppressedChecks: new Set(
    request.exceptions.flatMap((exception) =>
      "file" in exception ? [] : [mapOwnedCheckToAddress(exception)],
    ),
  ),
  changed: request.changed,
  renamed: request.renamed,
});

const listChangedPairs = (
  request: MeasuredComparing & { readonly places: readonly BoundCheckMeasurement[] },
): readonly BoundCheckMeasurement[] => [
  ...new Map(
    [
      ...request.places,
      ...request.findings,
      ...request.coverage.pairs,
      ...request.exceptions.flatMap((exception) => ("file" in exception ? [exception] : [])),
    ]
      .filter(({ file }) => request.changed.has(file))
      .map(({ check, file, ruleSet }) => {
        const pair = { check, file, ruleSet };
        return [mapOwnedPairToKey(pair), pair];
      }),
  ).values(),
];

const filterPlacesRunHere = <Place extends BoundCheckMeasurement>(request: {
  readonly places: readonly Place[];
  readonly leftElsewhere?: Comparing["leftElsewhere"];
}): readonly Place[] =>
  request.places.filter(
    (place) => !(request.leftElsewhere ?? []).includes(mapOwnedCheckToAddress(place)),
  );

const compareMeasuredDebt = (request: MeasuredComparing): readonly DebtComparisonIssue[] => {
  const baseDebts = mapPlacedRecordsToDebts(request.base.placements).map(({ debt }) => debt);
  const currentDebts = mapPlacedRecordsToDebts(request.records).map(({ debt }) => debt);
  const basePlaces = baseDebts.flatMap(mapDebtToCountedPlace);
  const counted = new Map(basePlaces.map((pair) => [mapOwnedPairToKey(pair), pair]));
  if (counted.size !== basePlaces.length) return [{ kind: "base-refused" }];
  const headPlaces = currentDebts.flatMap(mapDebtToCountedPlace);
  const reading = createPairReading({ ...request, counted });
  return [
    ...listWholeSymptomDebt({
      baseDebts,
      currentDebts,
      touched: request.touchedPaths,
      renamed: request.renamed,
    }),
    ...filterPlacesRunHere({ ...request, places: headPlaces }).flatMap((place) =>
      compareHeadCount({ place, reading }),
    ),
    ...filterPlacesRunHere({
      ...request,
      places: listChangedPairs({ ...request, places: [...basePlaces, ...headPlaces] }),
    }).flatMap((pair) => compareChangedPair({ pair, reading })),
    ...mapTotalsToIncreased(request.totals).map((increased): DebtComparisonIssue => ({
      kind: "increased",
      ...increased,
    })),
  ];
};

export const compareDebt = (request: Comparing): DebtComparison => {
  const { base, touched } = request;
  if (touched.measured !== "pinned-ancestor") {
    const revision =
      touched.measured === "no" && touched.base.state !== "not-given"
        ? touched.base.revision
        : undefined;
    return { revision, issues: [{ kind: "base-unavailable" }] };
  }
  const revision = touched.landingRevision;
  if (base.measured === "no") return { revision, issues: [{ kind: "base-unavailable" }] };
  const issues: DebtComparisonIssue[] = [];
  if (request.projection === "unmeasured") issues.push({ kind: "projection-unmeasured" });
  if (request.checks.length === 0) issues.push({ kind: "no-checks" });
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
    issues:
      issues.length === 0
        ? compareMeasuredDebt({ ...request, base, coverage, touchedPaths: touched.paths })
        : issues,
  };
};

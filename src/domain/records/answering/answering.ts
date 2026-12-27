import type {
  AttributedCheckException,
  CheckFinding,
  NamedGovernedRun,
} from "../../finding/governance.ts";
import type { CheckEngines, HeldCheck, RuleContent } from "../../language-layer/rule-content.ts";
import { SPECIFICS, type Specific } from "../../language-layer/specifics.ts";
import type { Check } from "../../language-layer/symptom-catalogue.ts";
import { exclusionOf } from "../../repository/exclusion.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { BoundCheckException } from "../../runner/check-observations.ts";
import type { HoneRecord, PlacedRecord } from "../hone-records/hone-record.ts";
import { mapPlacedRecordToDebt, mapPlacedRecordsToDebts } from "../hone-records/placed-debt.ts";
import {
  createResolvedSite,
  holdsAt,
  mapSiteToLackingSpecifics,
  mapSiteToUnreportedSpecifics,
  type UnreportedSpecific,
  listReachedPlaces,
  type RecipeChecks,
  type Site,
} from "../hone-records/record-reach.ts";
import type { Unjudged, UnjudgedCause } from "../hone-records/unjudged.ts";
import {
  type MeasurementIndex,
  createMeasurementIndex,
  mapPlaceToMeasurement,
  type RunMeasurements,
} from "../measurement/measured-at.ts";
import {
  type RecordsUnmeasured,
  createUnmeasuredForfeitures,
} from "../measurement/records-unmeasured.ts";
import { type CheckTotal, createCheckTotals } from "./check-totals.ts";
import {
  type CountedChecks,
  filterCountedTotals,
  mapDebtToHolding,
  filterCountedIssues,
} from "./counted-checks.ts";
import {
  compareDebt,
  type DebtComparison,
  type DebtComparisonEvidence,
} from "./debt-comparison.ts";
import {
  createDebtCounts,
  createUndercountedDebts,
  type DebtCount,
  mapDebtCountsToMiscounted,
  type MiscountedDebt,
} from "./debt-counts.ts";
import { mapTouchedSetToDebtForfeiture } from "./debt-forfeiture.ts";
import {
  mapAnsweredToObservedDebt,
  mapRecordsToDebtStanding,
  mapRecordToDebtStanding,
} from "./debt-standing.ts";
import { createFindingCounts, type FindingCounts } from "./finding-counts.ts";
import { createBaselinedPairs } from "./landing-escapes.ts";
import {
  placedInRecordOrder,
  type RecordsByPlace,
  recordsByPlaceOf,
  recordsReachingSites,
} from "./records-by-place.ts";

export type AnsweredFinding = {
  readonly finding: CheckFinding;
  readonly by: readonly PlacedRecord[];
};

export type HeldException = {
  readonly exception: Extract<AttributedCheckException, { readonly kind: "inline-disable" }>;
  readonly by: readonly PlacedRecord[];
};

export type PaidDebt = {
  readonly debt: PlacedRecord;
  readonly answeredBy: readonly PlacedRecord[];
};

export type StaleReason =
  | "credited-nothing"
  | "file-gone"
  | "file-excluded"
  | "file-fixture"
  | "file-vendored"
  | "file-generated"
  | "file-in-nested-repository";

export type UnansweringRecord = { readonly placed: PlacedRecord; readonly reason: StaleReason };

export type StaleRecord = UnansweringRecord | MiscountedDebt;

export type LackingBinding = {
  readonly placed: PlacedRecord;
  readonly lacking: readonly Specific[];
};

export type UnreportedBinding = {
  readonly placed: PlacedRecord;
  readonly unreported: readonly UnreportedSpecific[];
};

export type UnjudgedRecord = { readonly placed: PlacedRecord; readonly cause: UnjudgedCause };

type Catalogued = {
  readonly content: Pick<RuleContent, "symptom" | "namedBans">;
  readonly engines: CheckEngines<HeldCheck<"recipes">>;
};

export type AnsweringRequest = Catalogued & {
  readonly records: readonly PlacedRecord[];
  readonly findings: readonly CheckFinding[];
  readonly touched: TouchedSet;
  readonly runs: readonly NamedGovernedRun[];
  readonly measurements: RunMeasurements;
};

type ComparisonRequest = AnsweringRequest & {
  readonly readComparison: () => DebtComparisonEvidence;
};

export type FindingAssessment = (request: ComparisonRequest) => Answering;

type FindingAnswers = {
  readonly findings: readonly CheckFinding[];
  readonly answered: readonly AnsweredFinding[];
  readonly held: readonly HeldException[];
  readonly stale: readonly StaleRecord[];
  readonly lacking: readonly LackingBinding[];
  readonly unreported: readonly UnreportedBinding[];
  readonly unjudged: readonly UnjudgedRecord[];
  readonly forfeited: readonly PlacedRecord[];
  readonly paid: readonly PaidDebt[];
  readonly unrecorded: readonly AttributedCheckException[];
  readonly debtCounts: readonly DebtCount[];
  readonly debtFindingCounts: FindingCounts;
};

type TouchedFileAnswering = FindingAnswers & {
  readonly judged: "touched-debt";
  readonly unmeasured: readonly RecordsUnmeasured[];
};

type CountedAnswering = FindingAnswers & {
  readonly judged: "counted-debt";
  readonly unmeasured: readonly RecordsUnmeasured[];
  readonly debtComparison: DebtComparison;
  readonly checkTotals: readonly CheckTotal[];
};

export type Answering = TouchedFileAnswering | CountedAnswering;

export type ForfeitureJudgement =
  | Pick<TouchedFileAnswering, "judged">
  | Pick<CountedAnswering, "judged" | "debtComparison" | "checkTotals">;

type Holders = {
  readonly holders: readonly PlacedRecord[];
  readonly lacking: readonly LackingBinding[];
  readonly unreported: readonly UnreportedBinding[];
};

const mapSitesToHolders = (
  request: Pick<Catalogued, "content"> & {
    readonly byPlace: RecordsByPlace;
    readonly sites: readonly Site<HeldCheck<"recipes">>[];
  },
): Holders => {
  const { content } = request;
  const sites = request.sites.map((site) => createResolvedSite({ site }));
  const reaching = recordsReachingSites({ byPlace: request.byPlace, sites });
  return {
    holders: reaching.filter((placed) =>
      sites.some((site) => holdsAt({ content, record: placed.record, site }) === "holds"),
    ),
    lacking: reaching.flatMap((placed) => {
      const lacking = sites.flatMap((site) =>
        mapSiteToLackingSpecifics({ content, record: placed.record, site }),
      );
      return lacking.length === 0 ? [] : [{ placed, lacking }];
    }),
    unreported: reaching.flatMap((placed) => {
      const unreported = sites.flatMap((site) =>
        mapSiteToUnreportedSpecifics({ content, record: placed.record, site }),
      );
      return unreported.length === 0 ? [] : [{ placed, unreported }];
    }),
  };
};

const answersInDebtsPlace = (request: {
  readonly records: readonly PlacedRecord[];
}): readonly PlacedRecord[] =>
  request.records.filter(
    (placed) => mapRecordToDebtStanding({ record: placed.record }) === "answers-in-debts-place",
  );

const mapHoldersToAnswerers = (request: {
  readonly holders: readonly PlacedRecord[];
}): readonly PlacedRecord[] =>
  mapRecordsToDebtStanding({ records: request.holders }) === "answers-beside-debt"
    ? request.holders
    : request.holders.filter((placed) => mapPlacedRecordToDebt(placed) === undefined);

const mapHoldingsToAnswerersByHolder = (request: {
  readonly holdings: readonly (readonly PlacedRecord[])[];
}): ReadonlyMap<PlacedRecord, readonly { readonly answerers: readonly PlacedRecord[] }[]> =>
  Map.groupBy(
    request.holdings.flatMap((holders) => {
      const answerers = mapHoldersToAnswerers({ holders });
      return holders.map((holder) => ({ holder, answerers }));
    }),
    ({ holder }) => holder,
  );

const createPaidDebts = (request: {
  readonly inForce: readonly PlacedRecord[];
  readonly byPlace: RecordsByPlace;
  readonly holdings: readonly (readonly PlacedRecord[])[];
  readonly credited: ReadonlySet<PlacedRecord>;
}): readonly PaidDebt[] => {
  const answering = mapHoldingsToAnswerersByHolder(request);
  return request.inForce.flatMap((debt) => {
    if (request.credited.has(debt)) {
      return [];
    }
    const answeredBy = placedInRecordOrder({
      byPlace: request.byPlace,
      records: new Set((answering.get(debt) ?? []).flatMap(({ answerers }) => answerers)),
    });
    return answeredBy.length === 0 ? [] : [{ debt, answeredBy }];
  });
};

const mapTouchedSetToForfeitedRecords = (request: {
  readonly records: readonly PlacedRecord[];
  readonly touched: TouchedSet;
  readonly measurements: Pick<RunMeasurements, "nestedRepositories">;
}): readonly PlacedRecord[] =>
  request.records.filter((placed) => {
    const placedDebt = mapPlacedRecordToDebt(placed);
    return (
      placedDebt !== undefined &&
      exclusionOf({
        path: placedDebt.debt.file,
        excluded: request.measurements.nestedRepositories,
      }) === "checked" &&
      mapTouchedSetToDebtForfeiture({ touched: request.touched, file: placedDebt.debt.file }) ===
        "forfeits"
    );
  });

export const findingSitesOf = <Held extends Check>(request: {
  readonly finding: CheckFinding;
  readonly engines: Pick<CheckEngines<Held>, "checkOnEngine">;
}): readonly Site<Held>[] => {
  const { finding } = request;
  const resolved = request.engines.checkOnEngine(finding);
  return resolved.outcome === "failed"
    ? []
    : [
        {
          check: resolved.value,
          file: finding.file,
          specifics: finding.specifics ?? {},
        },
      ];
};

const fileOfNative = (request: {
  readonly exception: BoundCheckException;
}): readonly RepoPath[] => {
  switch (request.exception.kind) {
    case "command-line-option":
      return [];
    case "inline-disable":
    case "ignore":
    case "config-override":
    case "suppression-entry":
    case "inline-rule-config":
      return [request.exception.file];
  }
};

export const mapExceptionToNativeSites = <Held extends Check>(request: {
  readonly exception: BoundCheckException;
  readonly run: NamedGovernedRun;
  readonly engines: Pick<CheckEngines<Held>, "checkOnEngine">;
}): readonly Site<Held>[] => {
  if (!request.run.coverableKinds.includes(request.exception.kind)) {
    return [];
  }
  const resolved = request.engines.checkOnEngine({
    ...request.exception,
    engine: request.run.engine,
  });
  if (resolved.outcome === "failed") return [];
  const check = resolved.value;
  return fileOfNative(request).map((file) => ({
    symptom: check.symptom,
    check,
    file,
    specifics: {},
  }));
};

const createAttributedException = (request: {
  readonly exception: BoundCheckException;
  readonly engine: EngineId;
}): AttributedCheckException => ({
  ...request.exception,
  engine: request.engine,
});

type NativeHolding = {
  readonly exception: AttributedCheckException;
  readonly holders: readonly PlacedRecord[];
};

const mapRunsToNativeHoldings = (
  request: Catalogued & {
    readonly runs: readonly NamedGovernedRun[];
    readonly byPlace: RecordsByPlace;
  },
): readonly NativeHolding[] =>
  request.runs.flatMap((run) =>
    run.nativeExceptions.map((exception) => ({
      exception: createAttributedException({ exception, engine: run.engine }),
      holders: mapSitesToHolders({
        byPlace: request.byPlace,
        sites: mapExceptionToNativeSites({ exception, run, engines: request.engines }),
        content: request.content,
      }).holders,
    })),
  );

type StaleJudgement = { readonly judgement: "stale"; readonly reason: StaleReason } | Unjudged;

const createStaleJudgement = (
  request: RecipeChecks & {
    readonly record: HoneRecord;
    readonly measurements: MeasurementIndex;
  },
): StaleJudgement => {
  const reached = listReachedPlaces(request);
  const measurements = reached.map((place) =>
    mapPlaceToMeasurement({ measurements: request.measurements, reached: place }),
  );
  if (measurements.includes("not-measured")) {
    return { judgement: "unjudged", cause: "file-not-measured" };
  }
  if (measurements.includes("not-run")) {
    return { judgement: "unjudged", cause: "check-not-run" };
  }
  if (measurements.includes("excluded")) {
    return { judgement: "stale", reason: "file-excluded" };
  }
  if (measurements.includes("vendored")) {
    return { judgement: "stale", reason: "file-vendored" };
  }
  if (measurements.includes("fixture")) {
    return { judgement: "stale", reason: "file-fixture" };
  }
  if (measurements.includes("generated")) {
    return { judgement: "stale", reason: "file-generated" };
  }
  if (measurements.includes("nested-repository")) {
    return { judgement: "stale", reason: "file-in-nested-repository" };
  }
  if (measurements.includes("inapplicable") && !measurements.includes("measured")) {
    return { judgement: "unjudged", cause: "file-not-measured" };
  }
  return {
    judgement: "stale",
    reason: measurements.includes("gone") ? "file-gone" : "credited-nothing",
  };
};

type Staleness = {
  readonly stale: readonly UnansweringRecord[];
  readonly lacking: readonly LackingBinding[];
  readonly unreported: readonly UnreportedBinding[];
  readonly unjudged: readonly UnjudgedRecord[];
};

type PlacedJudgement = {
  readonly placed: PlacedRecord;
  readonly judged:
    | StaleJudgement
    | { readonly judgement: "lacking"; readonly lacking: readonly Specific[] }
    | { readonly judgement: "unreported"; readonly unreported: readonly UnreportedSpecific[] };
};

const mapJudgementToStale = (request: PlacedJudgement): readonly UnansweringRecord[] => {
  const { placed, judged } = request;
  switch (judged.judgement) {
    case "stale":
      return [{ placed, reason: judged.reason }];
    case "lacking":
    case "unreported":
    case "unjudged":
      return [];
  }
};

const createStaleness = (
  request: Pick<Catalogued, "engines"> & {
    readonly inForce: readonly PlacedRecord[];
    readonly credited: ReadonlySet<PlacedRecord>;
    readonly paidDebt: ReadonlySet<PlacedRecord>;
    readonly lacking: ReadonlyMap<PlacedRecord, readonly Specific[]>;
    readonly unreported: ReadonlyMap<PlacedRecord, readonly UnreportedSpecific[]>;
    readonly measurements: MeasurementIndex;
  },
): Staleness => {
  const judged = request.inForce
    .filter(
      (placed) =>
        placed.record.kind !== "dependency-record" &&
        !request.credited.has(placed) &&
        !request.paidDebt.has(placed),
    )
    .map((placed): PlacedJudgement => {
      const lacking = request.lacking.get(placed);
      if (lacking !== undefined) return { placed, judged: { judgement: "lacking", lacking } };
      const unreported = request.unreported.get(placed);
      if (unreported !== undefined)
        return { placed, judged: { judgement: "unreported", unreported } };
      return {
        placed,
        judged: createStaleJudgement({
          record: placed.record,
          checks: request.engines.checks,
          measurements: request.measurements,
        }),
      };
    });
  return {
    stale: judged.flatMap(mapJudgementToStale),
    lacking: judged.flatMap(({ placed, judged: each }) =>
      each.judgement === "lacking" ? [{ placed, lacking: each.lacking }] : [],
    ),
    unreported: judged.flatMap(({ placed, judged: each }) =>
      each.judgement === "unreported" ? [{ placed, unreported: each.unreported }] : [],
    ),
    unjudged: judged.flatMap(({ placed, judged: each }) =>
      each.judgement === "unjudged" ? [{ placed, cause: each.cause }] : [],
    ),
  };
};

const createStandingUnjudged = (request: {
  readonly inForce: readonly PlacedRecord[];
}): readonly UnjudgedRecord[] =>
  request.inForce.flatMap((placed) => {
    const { record } = placed;
    return (record.kind === "debt" || record.kind === "authorised-location") &&
      record.holding.held === "carried" &&
      record.holding.standing.judgement === "unjudged"
      ? [{ placed, cause: record.holding.standing.cause }]
      : [];
  });

type FindingHolding = Holders & { readonly finding: CheckFinding };

const findingHoldings = (
  request: Catalogued & {
    readonly findings: readonly CheckFinding[];
    readonly byPlace: RecordsByPlace;
  },
): readonly FindingHolding[] =>
  request.findings.map((finding) => ({
    finding,
    ...mapSitesToHolders({
      byPlace: request.byPlace,
      sites: findingSitesOf({ finding, engines: request.engines }),
      content: request.content,
    }),
  }));

const mapAnsweringToDebtFindings = (request: {
  readonly findings: readonly CheckFinding[];
  readonly answered: readonly AnsweredFinding[];
}): readonly CheckFinding[] => [
  ...request.findings,
  ...mapAnsweredToObservedDebt({ answered: request.answered }).map(({ finding }) => finding),
];

const mapHeldToDebtExceptions = (request: {
  readonly held: readonly HeldException[];
}): readonly HeldException["exception"][] =>
  mapAnsweredToObservedDebt({ answered: request.held }).map(({ exception }) => exception);

const mapAnsweringToDebtExceptions = (request: {
  readonly held: readonly HeldException[];
  readonly unrecorded: readonly AttributedCheckException[];
}): readonly HeldException["exception"][] => [
  ...mapHeldToDebtExceptions(request),
  ...request.unrecorded.flatMap((exception) =>
    exception.kind === "inline-disable" ? [exception] : [],
  ),
];

export const filterFindingsForDebtComparison = (
  request: Catalogued & {
    readonly findings: readonly CheckFinding[];
    readonly answered: readonly AnsweredFinding[];
    readonly landing: readonly PlacedRecord[];
  },
): readonly CheckFinding[] => {
  const observed = new Set(mapAnsweredToObservedDebt({ answered: request.answered }));
  const answered = new Set(
    request.answered.flatMap((entry) => (observed.has(entry) ? [] : [entry.finding])),
  );
  const landing = findingHoldings({
    ...request,
    findings: request.findings.filter((finding) => answered.has(finding)),
    byPlace: recordsByPlaceOf({ records: answersInDebtsPlace({ records: request.landing }) }),
  });
  const covered = new Set(
    landing.flatMap(({ finding, holders }) => (holders.length > 0 ? [finding] : [])),
  );
  return request.findings.filter((finding) => !covered.has(finding));
};

const heldExceptions = (request: {
  readonly natives: readonly NativeHolding[];
}): readonly HeldException[] =>
  request.natives.flatMap((native) =>
    native.exception.kind === "inline-disable" && native.holders.length > 0
      ? [{ exception: native.exception, by: mapHoldersToAnswerers({ holders: native.holders }) }]
      : [],
  );

const mapHoldingsToLacking = (request: {
  readonly holdings: readonly FindingHolding[];
}): ReadonlyMap<PlacedRecord, readonly Specific[]> =>
  new Map(
    [
      ...Map.groupBy(
        request.holdings.flatMap((holding) => holding.lacking),
        ({ placed }) => placed,
      ),
    ].map(([placed, entries]) => [
      placed,
      SPECIFICS.filter((specific) => entries.some(({ lacking }) => lacking.includes(specific))),
    ]),
  );

const mapHoldingsToUnreported = (request: {
  readonly holdings: readonly FindingHolding[];
}): ReadonlyMap<PlacedRecord, readonly UnreportedSpecific[]> =>
  new Map(
    [
      ...Map.groupBy(
        request.holdings.flatMap((holding) => holding.unreported),
        ({ placed }) => placed,
      ),
    ].map(([placed, entries]) => [
      placed,
      [
        ...new Map(
          entries
            .flatMap(({ unreported }) => unreported)
            .map((entry) => [`${entry.check} ${entry.specific}`, entry]),
        ).values(),
      ],
    ]),
  );

type Credit = {
  readonly judged: readonly AnsweredFinding[];
  readonly natives: readonly NativeHolding[];
  readonly holdings: readonly (readonly PlacedRecord[])[];
  readonly credited: ReadonlySet<PlacedRecord>;
  readonly lacking: ReadonlyMap<PlacedRecord, readonly Specific[]>;
  readonly unreported: ReadonlyMap<PlacedRecord, readonly UnreportedSpecific[]>;
};

const createCredit = (
  request: Catalogued & {
    readonly findings: readonly CheckFinding[];
    readonly runs: readonly NamedGovernedRun[];
    readonly byPlace: RecordsByPlace;
  },
): Credit => {
  const held = findingHoldings(request);
  const natives = mapRunsToNativeHoldings(request);
  const answers = held.map((holding) => ({
    holding,
    by: mapHoldersToAnswerers({ holders: holding.holders }),
  }));
  const judged = answers.map(({ holding, by }) => ({ finding: holding.finding, by }));
  return {
    judged,
    natives,
    holdings: [...held, ...natives].map((holding) => holding.holders),
    credited: new Set([
      ...judged.flatMap((entry) => entry.by),
      ...natives.flatMap((native) => mapHoldersToAnswerers({ holders: native.holders })),
    ]),
    lacking: mapHoldingsToLacking({
      holdings: answers.flatMap(({ holding, by }) => (by.length === 0 ? [holding] : [])),
    }),
    unreported: mapHoldingsToUnreported({ holdings: held }),
  };
};

const createRecordStanding = (
  request: Pick<Catalogued, "engines"> & {
    readonly inForce: readonly PlacedRecord[];
    readonly byPlace: RecordsByPlace;
    readonly credit: Credit;
    readonly measurements: RunMeasurements;
    readonly findings: readonly CheckFinding[];
    readonly answered: readonly AnsweredFinding[];
    readonly held: readonly HeldException[];
    readonly unrecorded: readonly AttributedCheckException[];
  },
): Pick<
  FindingAnswers,
  "paid" | "stale" | "lacking" | "unreported" | "unjudged" | "debtCounts" | "debtFindingCounts"
> => {
  const { engines, inForce } = request;
  const { credited } = request.credit;
  const paid = createPaidDebts({ ...request, holdings: request.credit.holdings, credited });
  const measurements = createMeasurementIndex({
    measurements: request.measurements,
    engines,
  });
  const staleness = createStaleness({
    inForce,
    credited,
    paidDebt: new Set(paid.map((entry) => entry.debt)),
    lacking: request.credit.lacking,
    unreported: request.credit.unreported,
    engines,
    measurements,
  });
  const debtFindingCounts = createFindingCounts({
    findings: [...mapAnsweringToDebtFindings(request), ...mapAnsweringToDebtExceptions(request)],
  });
  const counted = {
    credited: inForce.filter((placed) => credited.has(placed)),
    checks: engines.checks,
    measurements,
    counts: debtFindingCounts,
  };
  const debtCounts = createDebtCounts(counted);
  return {
    paid,
    stale: [
      ...staleness.stale,
      ...mapDebtCountsToMiscounted({ counts: debtCounts }),
      ...createUndercountedDebts(counted),
    ],
    lacking: staleness.lacking,
    unreported: staleness.unreported,
    unjudged: [...createStandingUnjudged({ inForce }), ...staleness.unjudged],
    debtCounts,
    debtFindingCounts,
  };
};

const judgeFindings = (
  request: AnsweringRequest & { readonly forfeited: readonly PlacedRecord[] },
): FindingAnswers => {
  const { engines, forfeited } = request;
  const forfeit = new Set(forfeited);
  const inForce = request.records.filter((placed) => !forfeit.has(placed));
  const byPlace = recordsByPlaceOf({ records: inForce });
  const credit = createCredit({ ...request, byPlace });
  const { judged, natives } = credit;
  const findings = judged.flatMap((entry) => (entry.by.length === 0 ? [entry.finding] : []));
  const answered = judged.filter((entry) => entry.by.length > 0);
  const held = heldExceptions({ natives });
  const unrecorded = natives.flatMap((native) =>
    native.holders.length === 0 ? [native.exception] : [],
  );
  return {
    ...createRecordStanding({
      engines,
      inForce,
      byPlace,
      credit,
      measurements: request.measurements,
      findings,
      answered,
      held,
      unrecorded,
    }),
    findings,
    answered,
    held,
    forfeited,
    unrecorded,
  };
};

export const answerFindings = (request: AnsweringRequest): TouchedFileAnswering => ({
  ...judgeFindings({ ...request, forfeited: mapTouchedSetToForfeitedRecords(request) }),
  judged: "touched-debt",
  unmeasured: createUnmeasuredForfeitures(request),
});

const countFindings = (
  request: ComparisonRequest & { readonly forfeited: readonly PlacedRecord[] },
): CountedAnswering => {
  const judged = judgeFindings(request);
  const comparison = request.readComparison();
  const { base } = comparison;
  const baselined = createBaselinedPairs(comparison);
  const debtFindings = filterFindingsForDebtComparison({
    ...request,
    answered: judged.answered,
    landing: base.measured === "yes" ? base.placements : [],
  });
  const checkTotals =
    base.measured === "yes"
      ? createCheckTotals({
          landing: mapPlacedRecordsToDebts(base.placements).map(({ debt }) => debt),
          observed: [...debtFindings, ...mapAnsweringToDebtExceptions(judged)],
          changed: comparison.changed,
          baselined,
        })
      : [];
  return {
    ...judged,
    judged: "counted-debt",
    unmeasured: [],
    checkTotals,
    debtComparison: compareDebt({
      ...comparison,
      records: request.records,
      touched: request.touched,
      findings: request.findings,
      answered: judged.debtFindingCounts,
      totals: checkTotals,
    }),
  };
};

export const answerCountedFindings = (request: ComparisonRequest): CountedAnswering =>
  countFindings({ ...request, forfeited: [] });

export const createCountedChecksAnswerer =
  (counting: { readonly counted: CountedChecks }) =>
  (request: ComparisonRequest): CountedAnswering => {
    const { counted } = counting;
    const answering = countFindings({
      ...request,
      forfeited: mapTouchedSetToForfeitedRecords(request).filter((placed) => {
        const placedDebt = mapPlacedRecordToDebt(placed);
        return (
          placedDebt !== undefined &&
          mapDebtToHolding({ counted, debt: placedDebt.debt }) === "pays-on-touch"
        );
      }),
    });
    return {
      ...answering,
      checkTotals: filterCountedTotals({ counted, totals: answering.checkTotals }),
      debtComparison: {
        ...answering.debtComparison,
        issues: filterCountedIssues({ counted, issues: answering.debtComparison.issues }),
      },
    };
  };

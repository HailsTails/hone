import { resolveObservedCheck } from "../../finding/finding-check.ts";
import type {
  AttributedCheckException,
  CheckFinding,
  NamedGovernedRun,
} from "../../finding/governance.ts";
import { gatheredOutcomes, listedOutcome } from "../../gathered-outcomes.ts";
import type {
  CheckEngines,
  RuleContent,
  SymptomUnheld,
} from "../../language-layer/rule-content.ts";
import { SPECIFICS, type Specific } from "../../language-layer/specifics.ts";
import type { SymptomCatalogue } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { Result } from "../../result.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { BoundCheckException } from "../../runner/check-observations.ts";
import type { HoneRecord, PlacedRecord } from "../hone-records/hone-record.ts";
import type { Unjudged, UnjudgedCause } from "../hone-records/unjudged.ts";
import {
  type MeasurementIndex,
  measurementIndexOf,
  measurementOf,
  type RunMeasurements,
} from "../measurement/measured-at.ts";
import {
  type RecordsUnmeasured,
  unmeasuredDebtForfeiture,
} from "../measurement/records-unmeasured.ts";
import { type CheckTotal, createCheckTotals } from "./check-totals.ts";
import {
  compareDebt,
  type DebtComparison,
  type DebtComparisonEvidence,
} from "./debt-comparison.ts";
import {
  createDebtCounts,
  type DebtCount,
  mapDebtCountsToOverCounted,
  type OverCountedDebt,
} from "./debt-counts.ts";
import { debtForfeitureAt } from "./debt-forfeiture.ts";
import { createFindingCounts, type FindingCounts } from "./finding-counts.ts";
import {
  createResolvedSite,
  holdsAt,
  mapSiteToLackingSpecifics,
  placesReachedBy,
  type Site,
} from "./record-reach.ts";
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

export type StaleReason = "credited-nothing" | "file-gone" | "file-excluded";

export type UnansweringRecord = { readonly placed: PlacedRecord; readonly reason: StaleReason };

export type StaleRecord = UnansweringRecord | OverCountedDebt;

export type LackingBinding = {
  readonly placed: PlacedRecord;
  readonly lacking: readonly Specific[];
};

export type UnjudgedRecord = { readonly placed: PlacedRecord; readonly cause: UnjudgedCause };

type DebtStanding = "answers-in-debts-place" | "answers-beside-debt";

type Catalogued = {
  readonly catalogue: SymptomCatalogue;
  readonly content: Pick<RuleContent<"recipes">, "symptoms"> & CheckEngines;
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

export type FindingAssessment = (request: ComparisonRequest) => Result<Answering, SymptomUnheld>;

type FindingAnswers = {
  readonly findings: readonly CheckFinding[];
  readonly answered: readonly AnsweredFinding[];
  readonly held: readonly HeldException[];
  readonly stale: readonly StaleRecord[];
  readonly lacking: readonly LackingBinding[];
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
};

const holdersAt = (
  request: Catalogued & { readonly byPlace: RecordsByPlace; readonly sites: readonly Site[] },
): Result<Holders, SymptomUnheld> => {
  const sites = gatheredOutcomes({
    outcomes: request.sites.map((site) =>
      listedOutcome({ outcome: createResolvedSite({ site, content: request.content }) }),
    ),
  });
  if (sites.outcome === "failed") return sites;
  const reaching = recordsReachingSites({ byPlace: request.byPlace, sites: sites.value });
  return {
    outcome: "ok",
    value: {
      holders: reaching.filter((placed) =>
        sites.value.some(
          (site) =>
            holdsAt({ record: placed.record, site, catalogue: request.catalogue }) === "holds",
        ),
      ),
      lacking: reaching.flatMap((placed) => {
        const lacking = sites.value.flatMap((site) =>
          mapSiteToLackingSpecifics({ record: placed.record, site, catalogue: request.catalogue }),
        );
        return lacking.length === 0 ? [] : [{ placed, lacking }];
      }),
    },
  };
};

const debtStandingOf = (request: { readonly record: HoneRecord }): DebtStanding => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
    case "dependency-record":
      return "answers-beside-debt";
    case "deviation":
      return "answers-in-debts-place";
    case "authorised-location":
      return record.holding.held === "carried" && record.holding.standing.judgement === "unjudged"
        ? "answers-beside-debt"
        : "answers-in-debts-place";
  }
};

const answersInDebtsPlace = (request: {
  readonly records: readonly PlacedRecord[];
}): readonly PlacedRecord[] =>
  request.records.filter(
    (placed) => debtStandingOf({ record: placed.record }) === "answers-in-debts-place",
  );

const answerersOf = (request: {
  readonly holders: readonly PlacedRecord[];
}): readonly PlacedRecord[] =>
  answersInDebtsPlace({ records: request.holders }).length === 0
    ? request.holders
    : request.holders.filter((placed) => placed.record.kind !== "debt");

const answerersByDebt = (request: {
  readonly holdings: readonly (readonly PlacedRecord[])[];
}): ReadonlyMap<PlacedRecord, readonly { readonly answerers: readonly PlacedRecord[] }[]> =>
  Map.groupBy(
    request.holdings.flatMap((holders) => {
      const answerers = answerersOf({ holders });
      return holders
        .filter((placed) => placed.record.kind === "debt")
        .map((debt) => ({ debt, answerers }));
    }),
    ({ debt }) => debt,
  );

const paidDebts = (request: {
  readonly inForce: readonly PlacedRecord[];
  readonly byPlace: RecordsByPlace;
  readonly holdings: readonly (readonly PlacedRecord[])[];
  readonly credited: ReadonlySet<PlacedRecord>;
}): readonly PaidDebt[] => {
  const answering = answerersByDebt(request);
  return request.inForce.flatMap((debt) => {
    if (debt.record.kind !== "debt" || request.credited.has(debt)) {
      return [];
    }
    const answeredBy = placedInRecordOrder({
      byPlace: request.byPlace,
      records: new Set((answering.get(debt) ?? []).flatMap(({ answerers }) => answerers)),
    });
    return answeredBy.length === 0 ? [] : [{ debt, answeredBy }];
  });
};

const forfeitedRecords = (request: {
  readonly records: readonly PlacedRecord[];
  readonly touched: TouchedSet;
}): readonly PlacedRecord[] =>
  request.records.filter(
    (placed) =>
      placed.record.kind === "debt" &&
      debtForfeitureAt({ touched: request.touched, file: placed.record.file }) === "forfeits",
  );

export const findingSitesOf = (request: {
  readonly finding: CheckFinding;
  readonly engines: CheckEngines;
}): readonly Site[] => {
  const { finding } = request;
  const resolved = resolveObservedCheck({ engines: request.engines, observation: finding });
  return resolved.outcome === "failed"
    ? []
    : [
        {
          symptom: resolved.value.symptom,
          check: { found: "check", check: resolved.value },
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

export const nativeSitesOf = (request: {
  readonly exception: BoundCheckException;
  readonly run: NamedGovernedRun;
  readonly engines: CheckEngines;
}): readonly Site[] => {
  if (!request.run.coverableKinds.includes(request.exception.kind)) {
    return [];
  }
  const resolved = resolveObservedCheck({
    engines: request.engines,
    observation: { ...request.exception, mechanism: request.run.mechanism },
  });
  if (resolved.outcome === "failed") return [];
  const check = resolved.value;
  return fileOfNative(request).map((file) => ({
    symptom: check.symptom,
    check: { found: "check", check },
    file,
    specifics: {},
  }));
};

const attributed = (request: {
  readonly exception: BoundCheckException;
  readonly mechanism: EngineId;
}): AttributedCheckException => ({
  ...request.exception,
  mechanism: request.mechanism,
});

type NativeHolding = {
  readonly exception: AttributedCheckException;
  readonly holders: readonly PlacedRecord[];
};

const nativeHoldings = (
  request: Catalogued & {
    readonly runs: readonly NamedGovernedRun[];
    readonly byPlace: RecordsByPlace;
  },
): Result<readonly NativeHolding[], SymptomUnheld> =>
  gatheredOutcomes({
    outcomes: request.runs.flatMap((run) =>
      run.nativeExceptions.map((exception): Result<readonly NativeHolding[], SymptomUnheld> => {
        const holders = holdersAt({
          byPlace: request.byPlace,
          sites: nativeSitesOf({ exception, run, engines: request.content }),
          catalogue: request.catalogue,
          content: request.content,
        });
        if (holders.outcome === "failed") return holders;
        return {
          outcome: "ok",
          value: [
            {
              exception: attributed({ exception, mechanism: run.mechanism }),
              holders: holders.value.holders,
            },
          ],
        };
      }),
    ),
  });

type StaleJudgement = { readonly judgement: "stale"; readonly reason: StaleReason } | Unjudged;

const createStaleJudgement = (
  request: Catalogued & { readonly record: HoneRecord; readonly measurements: MeasurementIndex },
): Result<StaleJudgement, SymptomUnheld> => {
  const reached = placesReachedBy(request);
  if (reached.outcome === "failed") return reached;
  const measurements = reached.value.map((place) =>
    measurementOf({ measurements: request.measurements, reached: place }),
  );
  if (measurements.includes("not-measured")) {
    return { outcome: "ok", value: { judgement: "unjudged", cause: "file-not-measured" } };
  }
  if (measurements.includes("excluded")) {
    return { outcome: "ok", value: { judgement: "stale", reason: "file-excluded" } };
  }
  return {
    outcome: "ok",
    value: {
      judgement: "stale",
      reason: measurements.includes("gone") ? "file-gone" : "credited-nothing",
    },
  };
};

type Staleness = {
  readonly stale: readonly UnansweringRecord[];
  readonly lacking: readonly LackingBinding[];
  readonly unjudged: readonly UnjudgedRecord[];
};

type PlacedJudgement = {
  readonly placed: PlacedRecord;
  readonly judged:
    | StaleJudgement
    | { readonly judgement: "lacking"; readonly lacking: readonly Specific[] };
};

const mapJudgementToStale = (request: PlacedJudgement): readonly UnansweringRecord[] => {
  const { placed, judged } = request;
  switch (judged.judgement) {
    case "stale":
      return [{ placed, reason: judged.reason }];
    case "lacking":
    case "unjudged":
      return [];
  }
};

const createStaleness = (
  request: Catalogued & {
    readonly inForce: readonly PlacedRecord[];
    readonly credited: ReadonlySet<PlacedRecord>;
    readonly paidDebt: ReadonlySet<PlacedRecord>;
    readonly lacking: ReadonlyMap<PlacedRecord, readonly Specific[]>;
    readonly measurements: MeasurementIndex;
  },
): Result<Staleness, SymptomUnheld> => {
  const judged = gatheredOutcomes({
    outcomes: request.inForce
      .filter(
        (placed) =>
          placed.record.kind !== "dependency-record" &&
          !request.credited.has(placed) &&
          !request.paidDebt.has(placed),
      )
      .map((placed): Result<readonly PlacedJudgement[], SymptomUnheld> => {
        const lacking = request.lacking.get(placed);
        if (lacking !== undefined) {
          return { outcome: "ok", value: [{ placed, judged: { judgement: "lacking", lacking } }] };
        }
        const judgement = createStaleJudgement({
          record: placed.record,
          catalogue: request.catalogue,
          content: request.content,
          measurements: request.measurements,
        });
        return judgement.outcome === "failed"
          ? judgement
          : { outcome: "ok", value: [{ placed, judged: judgement.value }] };
      }),
  });
  if (judged.outcome === "failed") return judged;
  return {
    outcome: "ok",
    value: {
      stale: judged.value.flatMap(mapJudgementToStale),
      lacking: judged.value.flatMap(({ placed, judged: each }) =>
        each.judgement === "lacking" ? [{ placed, lacking: each.lacking }] : [],
      ),
      unjudged: judged.value.flatMap(({ placed, judged: each }) =>
        each.judgement === "unjudged" ? [{ placed, cause: each.cause }] : [],
      ),
    },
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
): Result<readonly FindingHolding[], SymptomUnheld> =>
  gatheredOutcomes({
    outcomes: request.findings.map((finding): Result<readonly FindingHolding[], SymptomUnheld> => {
      const holders = holdersAt({
        byPlace: request.byPlace,
        sites: findingSitesOf({ finding, engines: request.content }),
        catalogue: request.catalogue,
        content: request.content,
      });
      if (holders.outcome === "failed") return holders;
      return { outcome: "ok", value: [{ finding, ...holders.value }] };
    }),
  });

const mapAnsweringToDebtFindings = (request: {
  readonly findings: readonly CheckFinding[];
  readonly answered: readonly AnsweredFinding[];
}): readonly CheckFinding[] => [
  ...request.findings,
  ...request.answered.flatMap(({ finding, by }) =>
    answersInDebtsPlace({ records: by }).length === 0 ? [finding] : [],
  ),
];

export const filterFindingsForDebtComparison = (
  request: Catalogued & {
    readonly findings: readonly CheckFinding[];
    readonly answered: readonly AnsweredFinding[];
    readonly landing: readonly PlacedRecord[];
  },
): Result<readonly CheckFinding[], SymptomUnheld> => {
  const answered = new Set(
    request.answered.flatMap(({ finding, by }) =>
      answersInDebtsPlace({ records: by }).length === 0 ? [] : [finding],
    ),
  );
  const landing = findingHoldings({
    ...request,
    findings: request.findings.filter((finding) => answered.has(finding)),
    byPlace: recordsByPlaceOf({ records: answersInDebtsPlace({ records: request.landing }) }),
  });
  if (landing.outcome === "failed") return landing;
  const covered = new Set(
    landing.value.flatMap(({ finding, holders }) => (holders.length > 0 ? [finding] : [])),
  );
  return {
    outcome: "ok",
    value: request.findings.filter((finding) => !covered.has(finding)),
  };
};

const heldExceptions = (request: {
  readonly natives: readonly NativeHolding[];
}): readonly HeldException[] =>
  request.natives.flatMap((native) =>
    native.exception.kind === "inline-disable" && native.holders.length > 0
      ? [{ exception: native.exception, by: answerersOf({ holders: native.holders }) }]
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

type Credit = {
  readonly judged: readonly AnsweredFinding[];
  readonly natives: readonly NativeHolding[];
  readonly holdings: readonly (readonly PlacedRecord[])[];
  readonly credited: ReadonlySet<PlacedRecord>;
  readonly lacking: ReadonlyMap<PlacedRecord, readonly Specific[]>;
};

const createCredit = (
  request: Catalogued & {
    readonly findings: readonly CheckFinding[];
    readonly runs: readonly NamedGovernedRun[];
    readonly byPlace: RecordsByPlace;
  },
): Result<Credit, SymptomUnheld> => {
  const held = findingHoldings(request);
  if (held.outcome === "failed") return held;
  const natives = nativeHoldings(request);
  if (natives.outcome === "failed") return natives;
  const judged = held.value.map((entry) => ({
    finding: entry.finding,
    by: answerersOf({ holders: entry.holders }),
  }));
  return {
    outcome: "ok",
    value: {
      judged,
      natives: natives.value,
      holdings: [...held.value, ...natives.value].map((holding) => holding.holders),
      credited: new Set([
        ...judged.flatMap((entry) => entry.by),
        ...natives.value.flatMap((native) => answerersOf({ holders: native.holders })),
      ]),
      lacking: mapHoldingsToLacking({ holdings: held.value }),
    },
  };
};

const createRecordStanding = (
  request: Catalogued & {
    readonly inForce: readonly PlacedRecord[];
    readonly byPlace: RecordsByPlace;
    readonly credit: Credit;
    readonly measurements: RunMeasurements;
    readonly findings: readonly CheckFinding[];
    readonly answered: readonly AnsweredFinding[];
  },
): Result<
  Pick<
    FindingAnswers,
    "paid" | "stale" | "lacking" | "unjudged" | "debtCounts" | "debtFindingCounts"
  >,
  SymptomUnheld
> => {
  const { catalogue, content, inForce } = request;
  const { credited } = request.credit;
  const paid = paidDebts({ ...request, holdings: request.credit.holdings, credited });
  const measurements = measurementIndexOf({ measurements: request.measurements });
  const staleness = createStaleness({
    inForce,
    credited,
    paidDebt: new Set(paid.map((entry) => entry.debt)),
    lacking: request.credit.lacking,
    catalogue,
    content,
    measurements,
  });
  if (staleness.outcome === "failed") return staleness;
  const debtFindingCounts = createFindingCounts({
    findings: mapAnsweringToDebtFindings(request),
  });
  const debtCounts = createDebtCounts({
    credited: inForce.filter((placed) => credited.has(placed)),
    catalogue,
    content,
    measurements,
    counts: debtFindingCounts,
  });
  if (debtCounts.outcome === "failed") return debtCounts;
  return {
    outcome: "ok",
    value: {
      paid,
      stale: [
        ...staleness.value.stale,
        ...mapDebtCountsToOverCounted({ counts: debtCounts.value }),
      ],
      lacking: staleness.value.lacking,
      unjudged: [...createStandingUnjudged({ inForce }), ...staleness.value.unjudged],
      debtCounts: debtCounts.value,
      debtFindingCounts,
    },
  };
};

const judgeFindings = (
  request: AnsweringRequest & { readonly forfeited: readonly PlacedRecord[] },
): Result<FindingAnswers, SymptomUnheld> => {
  const { catalogue, content, forfeited } = request;
  const forfeit = new Set(forfeited);
  const inForce = request.records.filter((placed) => !forfeit.has(placed));
  const byPlace = recordsByPlaceOf({ records: inForce });
  const credit = createCredit({ ...request, byPlace });
  if (credit.outcome === "failed") return credit;
  const { judged, natives } = credit.value;
  const findings = judged.flatMap((entry) => (entry.by.length === 0 ? [entry.finding] : []));
  const answered = judged.filter((entry) => entry.by.length > 0);
  const standing = createRecordStanding({
    catalogue,
    content,
    inForce,
    byPlace,
    credit: credit.value,
    measurements: request.measurements,
    findings,
    answered,
  });
  if (standing.outcome === "failed") return standing;
  return {
    outcome: "ok",
    value: {
      ...standing.value,
      findings,
      answered,
      held: heldExceptions({ natives }),
      forfeited,
      unrecorded: natives.flatMap((native) =>
        native.holders.length === 0 ? [native.exception] : [],
      ),
    },
  };
};

export const answerFindings = (
  request: AnsweringRequest,
): Result<TouchedFileAnswering, SymptomUnheld> => {
  const judged = judgeFindings({ ...request, forfeited: forfeitedRecords(request) });
  return judged.outcome === "failed"
    ? judged
    : {
        outcome: "ok",
        value: {
          ...judged.value,
          judged: "touched-debt",
          unmeasured: unmeasuredDebtForfeiture(request),
        },
      };
};

export const answerCountedFindings = (
  request: ComparisonRequest,
): Result<CountedAnswering, SymptomUnheld> => {
  const judged = judgeFindings({ ...request, forfeited: [] });
  if (judged.outcome === "failed") return judged;
  const comparison = request.readComparison();
  const { base } = comparison;
  const debtFindings = filterFindingsForDebtComparison({
    ...request,
    answered: judged.value.answered,
    landing: base.measured === "yes" ? base.placements : [],
  });
  if (debtFindings.outcome === "failed") return debtFindings;
  const checkTotals =
    base.measured === "yes"
      ? createCheckTotals({
          landing: base.placements.flatMap(({ record }) =>
            record.kind === "debt" ? [record] : [],
          ),
          observed: debtFindings.value,
          changed: comparison.changed,
        })
      : [];
  return {
    outcome: "ok",
    value: {
      ...judged.value,
      judged: "counted-debt",
      unmeasured: [],
      checkTotals,
      debtComparison: compareDebt({
        ...comparison,
        records: request.records,
        touched: request.touched,
        findings: request.findings,
        answered: judged.value.debtFindingCounts,
        totals: checkTotals,
      }),
    },
  };
};

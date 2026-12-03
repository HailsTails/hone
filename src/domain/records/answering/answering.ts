import { resolveObservedCheck } from "../../finding/finding-check.ts";
import type {
  AttributedCheckException,
  CheckFinding,
  NamedGovernedRun,
} from "../../finding/governance.ts";
import type { HeldCheck, HeldChecks } from "../../language-layer/rule-content.ts";
import type { Check, SymptomCatalogue } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { BoundCheckException } from "../../runner/check-observations.ts";
import type { HoneRecord, PlacedRecord } from "../hone-records/hone-record.ts";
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
import {
  compareDebt,
  type DebtComparison,
  type DebtComparisonEvidence,
} from "./debt-comparison.ts";
import { debtForfeitureAt } from "./debt-forfeiture.ts";
import {
  createResolvedSite,
  holdsAt,
  type PartyReport,
  placesReachedBy,
  type Site,
} from "./record-reach.ts";
import {
  placedInRecordOrder,
  type RecordsByPlace,
  recordsByPlaceOf,
  recordsReachingSites,
} from "./records-by-place.ts";

export type RaisedFinding = { readonly finding: CheckFinding; readonly party: PartyReport };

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

export type StaleRecord = { readonly placed: PlacedRecord; readonly reason: StaleReason };

type DebtStanding = "answers-in-debts-place" | "answers-beside-debt";

type Catalogued = {
  readonly catalogue: SymptomCatalogue;
  readonly held: HeldChecks<"recipes">;
};

export type AnsweringRequest = Catalogued & {
  readonly records: readonly PlacedRecord[];
  readonly findings: readonly RaisedFinding[];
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
  readonly forfeited: readonly PlacedRecord[];
  readonly paid: readonly PaidDebt[];
  readonly unrecorded: readonly AttributedCheckException[];
};

type TouchedFileAnswering = FindingAnswers & {
  readonly judged: "touched-debt";
  readonly unmeasured: readonly RecordsUnmeasured[];
};

type CountedAnswering = FindingAnswers & {
  readonly judged: "counted-debt";
  readonly unmeasured: readonly RecordsUnmeasured[];
  readonly debtComparison: DebtComparison;
};

export type Answering = TouchedFileAnswering | CountedAnswering;

export type ForfeitureJudgement =
  | Pick<TouchedFileAnswering, "judged">
  | Pick<CountedAnswering, "judged" | "debtComparison">;

const NOT_REPORTED: PartyReport = { reported: "not-reported" };

const holdersAt = (
  request: Pick<Catalogued, "catalogue"> & {
    readonly byPlace: RecordsByPlace;
    readonly sites: readonly Site<HeldCheck<"recipes">>[];
  },
): readonly PlacedRecord[] => {
  const sites = request.sites.map((site) => createResolvedSite({ site }));
  return recordsReachingSites({ byPlace: request.byPlace, sites }).filter((placed) =>
    sites.some(
      (site) => holdsAt({ record: placed.record, site, catalogue: request.catalogue }) === "holds",
    ),
  );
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
      return record.holding.held === "carried" && record.holding.standing === "unjudged"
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

export const findingSitesOf = <Held extends Check>(request: {
  readonly raised: RaisedFinding;
  readonly catalogue: { readonly checks: readonly Held[] };
}): readonly Site<Held>[] => {
  const { finding, party } = request.raised;
  const resolved = resolveObservedCheck({ catalogue: request.catalogue, observation: finding });
  return resolved.resolved === "none"
    ? []
    : [
        {
          symptom: resolved.check.symptom,
          check: { found: "check", check: resolved.check },
          file: finding.file,
          party,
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

export const nativeSitesOf = <Held extends Check>(request: {
  readonly exception: BoundCheckException;
  readonly run: NamedGovernedRun;
  readonly catalogue: { readonly checks: readonly Held[] };
}): readonly Site<Held>[] => {
  if (!request.run.coverableKinds.includes(request.exception.kind)) {
    return [];
  }
  const resolved = resolveObservedCheck({
    catalogue: request.catalogue,
    observation: { ...request.exception, mechanism: request.run.mechanism },
  });
  if (resolved.resolved === "none") return [];
  const { check } = resolved;
  return fileOfNative(request).map((file) => ({
    symptom: check.symptom,
    check: { found: "check", check },
    file,
    party: NOT_REPORTED,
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
): readonly NativeHolding[] =>
  request.runs.flatMap((run) =>
    run.nativeExceptions.map((exception) => ({
      exception: attributed({ exception, mechanism: run.mechanism }),
      holders: holdersAt({
        byPlace: request.byPlace,
        sites: nativeSitesOf({ exception, run, catalogue: { checks: request.held } }),
        catalogue: request.catalogue,
      }),
    })),
  );

const staleReasonOf = (
  request: Pick<Catalogued, "held"> & {
    readonly record: HoneRecord;
    readonly measurements: MeasurementIndex;
  },
): StaleReason | "unjudged" => {
  const measurements = placesReachedBy(request).map((place) =>
    measurementOf({ measurements: request.measurements, reached: place }),
  );
  if (measurements.includes("not-measured")) {
    return "unjudged";
  }
  if (measurements.includes("excluded")) {
    return "file-excluded";
  }
  return measurements.includes("gone") ? "file-gone" : "credited-nothing";
};

const staleRecords = (
  request: Pick<Catalogued, "held"> & {
    readonly inForce: readonly PlacedRecord[];
    readonly credited: ReadonlySet<PlacedRecord>;
    readonly paidDebt: ReadonlySet<PlacedRecord>;
    readonly measurements: MeasurementIndex;
  },
): readonly StaleRecord[] =>
  request.inForce
    .filter(
      (placed) =>
        placed.record.kind !== "dependency-record" &&
        !request.credited.has(placed) &&
        !request.paidDebt.has(placed),
    )
    .flatMap((placed) => {
      const reason = staleReasonOf({
        record: placed.record,
        held: request.held,
        measurements: request.measurements,
      });
      return reason === "unjudged" ? [] : [{ placed, reason }];
    });

type FindingHolding = {
  readonly finding: CheckFinding;
  readonly holders: readonly PlacedRecord[];
};

const findingHoldings = (
  request: Catalogued & {
    readonly findings: readonly RaisedFinding[];
    readonly byPlace: RecordsByPlace;
  },
): readonly FindingHolding[] =>
  request.findings.map((raised) => ({
    finding: raised.finding,
    holders: holdersAt({
      byPlace: request.byPlace,
      sites: findingSitesOf({ raised, catalogue: { checks: request.held } }),
      catalogue: request.catalogue,
    }),
  }));

export const filterFindingsForDebtComparison = (
  request: Catalogued & {
    readonly findings: readonly RaisedFinding[];
    readonly answered: readonly AnsweredFinding[];
    readonly landing: readonly PlacedRecord[];
  },
): readonly CheckFinding[] => {
  const answered = new Set(
    request.answered.flatMap(({ finding, by }) =>
      answersInDebtsPlace({ records: by }).length === 0 ? [] : [finding],
    ),
  );
  const landing = findingHoldings({
    ...request,
    findings: request.findings.filter(({ finding }) => answered.has(finding)),
    byPlace: recordsByPlaceOf({ records: answersInDebtsPlace({ records: request.landing }) }),
  });
  const covered = new Set(
    landing.flatMap(({ finding, holders }) => (holders.length > 0 ? [finding] : [])),
  );
  return request.findings.map(({ finding }) => finding).filter((finding) => !covered.has(finding));
};

const heldExceptions = (request: {
  readonly natives: readonly NativeHolding[];
}): readonly HeldException[] =>
  request.natives.flatMap((native) =>
    native.exception.kind === "inline-disable" && native.holders.length > 0
      ? [{ exception: native.exception, by: answerersOf({ holders: native.holders }) }]
      : [],
  );

const judgeFindings = (
  request: AnsweringRequest & { readonly forfeited: readonly PlacedRecord[] },
): FindingAnswers => {
  const { catalogue, held: heldChecks, forfeited } = request;
  const forfeit = new Set(forfeited);
  const inForce = request.records.filter((placed) => !forfeit.has(placed));
  const byPlace = recordsByPlaceOf({ records: inForce });
  const held = findingHoldings({
    findings: request.findings,
    byPlace,
    catalogue,
    held: heldChecks,
  });
  const natives = nativeHoldings({ runs: request.runs, byPlace, catalogue, held: heldChecks });
  const judged = held.map((entry) => ({
    finding: entry.finding,
    by: answerersOf({ holders: entry.holders }),
  }));
  const credited = new Set([
    ...judged.flatMap((entry) => entry.by),
    ...natives.flatMap((native) => answerersOf({ holders: native.holders })),
  ]);
  const paid = paidDebts({
    inForce,
    byPlace,
    holdings: [...held, ...natives].map((holding) => holding.holders),
    credited,
  });
  const stale = staleRecords({
    inForce,
    credited,
    paidDebt: new Set(paid.map((entry) => entry.debt)),
    held: heldChecks,
    measurements: measurementIndexOf({ measurements: request.measurements }),
  });
  const answered = judged.filter((entry) => entry.by.length > 0);
  return {
    findings: judged.flatMap((entry) => (entry.by.length === 0 ? [entry.finding] : [])),
    answered,
    held: heldExceptions({ natives }),
    stale,
    forfeited,
    paid,
    unrecorded: natives.flatMap((native) =>
      native.holders.length === 0 ? [native.exception] : [],
    ),
  };
};

export const answerFindings = (request: AnsweringRequest): TouchedFileAnswering => ({
  ...judgeFindings({ ...request, forfeited: forfeitedRecords(request) }),
  judged: "touched-debt",
  unmeasured: unmeasuredDebtForfeiture(request),
});

export const answerCountedFindings = (request: ComparisonRequest): CountedAnswering => {
  const judged = judgeFindings({ ...request, forfeited: [] });
  const comparison = request.readComparison();
  const { base } = comparison;
  const debtFindings = filterFindingsForDebtComparison({
    ...request,
    answered: judged.answered,
    landing: base.measured === "yes" ? base.placements : [],
  });
  return {
    ...judged,
    judged: "counted-debt",
    unmeasured: [],
    debtComparison: compareDebt({
      ...comparison,
      records: request.records,
      touched: request.touched,
      findings: request.findings.map(({ finding }) => finding),
      debtFindings,
    }),
  };
};

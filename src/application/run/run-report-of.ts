import { findingSiteOf } from "../../domain/finding/check-site.ts";
import type { CheckFinding } from "../../domain/finding/governance.ts";
import { gatheredOutcomes } from "../../domain/gathered-outcomes.ts";
import {
  type CheckEngines,
  mapAddressToSymptom,
  type RuleContent,
  type SymptomUnheld,
} from "../../domain/language-layer/rule-content.ts";
import type {
  Check,
  Symptom,
  SymptomAddress,
  SymptomCatalogue,
} from "../../domain/language-layer/symptom-catalogue.ts";
import {
  type Answering,
  type FindingAssessment,
  type RaisedFinding,
} from "../../domain/records/answering/answering.ts";
import type { DebtComparisonEvidence } from "../../domain/records/answering/debt-comparison.ts";
import type { PartyReport } from "../../domain/records/answering/record-reach.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import { carriedListingOf } from "../../domain/records/hone-records/record-listings.ts";
import type { RunMeasurements } from "../../domain/records/measurement/measured-at.ts";
import {
  carriedJudgementOf,
  unmeasuredCarriedRecords,
} from "../../domain/records/measurement/records-unmeasured.ts";
import type {
  AssessmentLeftElsewhere,
  RunAssessment,
  RunReport,
  StaleEntry,
} from "../../domain/report/run-report.ts";
import { excludeProjectionOutputs } from "../../domain/repository/projection-outputs.ts";
import type { RenamedPaths } from "../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { baseJudgementOf, type TouchedSet } from "../../domain/repository/touched-set.ts";
import type { Result } from "../../domain/result.ts";
import { sameOwnedName } from "../../domain/rule-set/rule-set-identity.ts";
import type { SettingsNote } from "../../domain/settings/settings-note.ts";
import type { NamedEngineRun } from "../ports/engine/engine-run.ts";
import {
  engineProblemsOf,
  engineUnmeasuredOf,
  runMeasurementsOf,
  type SelectedEngineCheck,
} from "./engines/engine-states.ts";
import type { NamedSettingsReading } from "./settings/read-settings.ts";

type ReportInputs = {
  readonly catalogue: SymptomCatalogue;
  readonly content: Pick<RuleContent, "symptoms"> & CheckEngines;
  readonly excluded: readonly RepoPath[];
  readonly notes: readonly SettingsNote[];
  readonly records: RecordsReading;
  readonly touched: TouchedSet;
  readonly changed: ReadonlySet<RepoPath>;
  readonly renamed: RenamedPaths;
  readonly tracked: readonly RepoPath[];
  readonly unmatchedExcludes: readonly RepoPath[];
  readonly available: readonly Check[];
};

const partyOf = (request: { readonly finding: CheckFinding }): PartyReport =>
  request.finding.importSpecifier === undefined
    ? { reported: "not-reported" }
    : { reported: "specifier", specifier: request.finding.importSpecifier };

const symptomsOf = (request: {
  readonly content: Pick<RuleContent, "symptoms"> & CheckEngines;
  readonly findings: readonly CheckFinding[];
}): Result<readonly Symptom[], SymptomUnheld> => {
  const named = request.findings.flatMap((finding): readonly SymptomAddress[] => {
    const site = findingSiteOf({ engines: request.content, finding });
    return site.sited === "check" ? [site.address.symptom] : [];
  });
  return gatheredOutcomes({
    outcomes: named
      .filter(
        (symptom, index) =>
          named.findIndex(
            (earlier) => sameOwnedName({ left: earlier, right: symptom }) === "same",
          ) === index,
      )
      .map((symptom): Result<readonly Symptom[], SymptomUnheld> => {
        const found = mapAddressToSymptom({ content: request.content, symptom });
        return found.outcome === "failed" ? found : { outcome: "ok", value: [found.value] };
      }),
  });
};

const forfeitureLeftElsewhereOf = (request: ReportInputs): readonly AssessmentLeftElsewhere[] =>
  baseJudgementOf({ touched: request.touched }) === "left-to-another-run"
    ? [
        {
          concern: "forfeiture",
          assessedBy: "elsewhere",
          debts: request.records.records.filter((placed) => placed.record.kind === "debt").length,
        },
      ]
    : [];

const carriedStandingLeftElsewhereOf = (
  request: ReportInputs,
): readonly AssessmentLeftElsewhere[] => {
  const judgement = carriedJudgementOf({
    records: request.records.records,
    base: request.records.base,
    touched: request.touched,
  });
  return judgement.judgement === "left-elsewhere"
    ? [{ concern: "carried-standing", assessedBy: "elsewhere", carried: judgement.carried }]
    : [];
};

const nestedProjectionAssessments = (runs: readonly NamedEngineRun[]): readonly RunAssessment[] =>
  runs.flatMap(({ mechanism, projection, measured, nestedConfigurations }) =>
    (projection === "current" ||
      projection === "current-with-file" ||
      projection === "out-of-date") &&
    measured.length > 0 &&
    nestedConfigurations.length > 0
      ? [
          {
            concern: "nested-projection",
            engine: { name: mechanism },
            folders: nestedConfigurations,
          },
        ]
      : [],
  );

const assessmentOf = (
  request: ReportInputs & { readonly runs: readonly NamedEngineRun[] },
): readonly RunAssessment[] => [
  ...forfeitureLeftElsewhereOf(request),
  ...carriedStandingLeftElsewhereOf(request),
  ...nestedProjectionAssessments(request.runs),
];

type ReportStatus = Pick<RunReport, "not-adopted" | "not-run" | "editions" | "projection-problems">;

const reportAfterAnswering = (
  request: ReportInputs & {
    readonly answering: Answering;
    readonly status: ReportStatus;
    readonly runs: readonly NamedEngineRun[];
    readonly unmeasured: RunReport["unmeasured"];
  },
): Result<RunReport, SymptomUnheld> => {
  const { answering, content, records, runs } = request;
  const symptoms = symptomsOf({ content, findings: answering.findings });
  if (symptoms.outcome === "failed") {
    return symptoms;
  }
  const report: RunReport = {
    ...request.status,
    excluded: request.excluded,
    findings: answering.findings,
    answered: answering.answered,
    held: answering.held,
    available: request.available,
    stale: [
      ...answering.stale.map((record): StaleEntry => ({ kind: "record", record })),
      ...request.unmatchedExcludes.map((exclude): StaleEntry => ({ kind: "exclude", exclude })),
    ],
    unjudged: answering.unjudged,
    forfeited: answering.forfeited,
    unrecorded: answering.unrecorded,
    debtCounts: answering.debtCounts,
    debtFindingCounts: answering.debtFindingCounts,
    misnamed: runs.flatMap((run) => run.misnamedRuleIds),
    paid: answering.paid,
    refused: records.refused,
    unmeasured: [...answering.unmeasured, ...request.unmeasured],
    ...(answering.judged === "counted-debt"
      ? {
          judged: answering.judged,
          debtComparison: answering.debtComparison,
          checkTotals: answering.checkTotals,
        }
      : { judged: answering.judged }),
    assessment: assessmentOf(request),
    "settings-notes": request.notes,
    "record-notes": records.notes,
    carried: carriedListingOf({ records: records.records }),
    symptoms: symptoms.value,
  };
  return { outcome: "ok", value: report };
};

export type RunReportRequest = ReportInputs & {
  readonly selection: NamedSettingsReading["selection"];
  readonly answer: FindingAssessment;
  readonly runs: readonly NamedEngineRun[];
};

const createComparisonCoverage = (request: {
  readonly runs: readonly NamedEngineRun[];
  readonly selected: readonly SelectedEngineCheck[];
}): DebtComparisonEvidence["coverage"] => {
  const outputs = new Set(request.runs.flatMap(({ comparedOutputs }) => comparedOutputs));
  const scoped = request.runs.flatMap(({ mechanism, coverage }) =>
    coverage.kind === "scoped" ? [{ mechanism, ...coverage }] : [],
  );
  const candidates = new Map(
    scoped.map(({ mechanism, candidateFiles }) => [
      mechanism,
      excludeProjectionOutputs({ files: candidateFiles, outputs }),
    ]),
  );
  const unavailable = new Set(
    request.selected.flatMap(({ engine }) => (candidates.has(engine) ? [] : [engine])),
  );
  return unavailable.size > 0
    ? { kind: "scope-unavailable", engines: [...unavailable] }
    : {
        kind: "scoped",
        pairs: request.selected.flatMap(({ address: check, engine }) =>
          (candidates.get(engine) ?? []).map((file) => ({ check, file })),
        ),
        inapplicable: scoped.flatMap(({ inapplicable }) => inapplicable),
      };
};

const createComparisonEvidence = (
  request: RunReportRequest & {
    readonly status: ReportStatus;
    readonly unmeasured: RunReport["unmeasured"];
    readonly selected: readonly SelectedEngineCheck[];
    readonly measurements: RunMeasurements;
  },
): DebtComparisonEvidence => ({
  base: request.records.base,
  ruleSets: request.selection.selected.map(({ binding }) => binding.ruleSet),
  coverage: createComparisonCoverage(request),
  measured: request.measurements.runs.flatMap(({ measured, selected }) => {
    const chosen = new Set(selected);
    return measured.filter(({ check }) => chosen.has(check));
  }),
  exceptions: request.runs.flatMap(({ nativeExceptions }) => nativeExceptions),
  changed: request.changed,
  renamed: request.renamed,
  projection:
    request.status["projection-problems"].length === 0 && request.unmeasured.length === 0
      ? "current"
      : "unmeasured",
});

export const namedRunReportOf = (request: RunReportRequest): Result<RunReport, SymptomUnheld> => {
  const { records, runs, selection } = request;
  const selected = selection.selected.map(({ binding }) => binding);
  const status = {
    "not-adopted": selection.notAdopted.map(({ check }) => check),
    "not-run": selection.notRun.map(({ check }) => check),
    editions: selection.selected
      .filter(({ editions }) => editions.declared.length > 1)
      .map(({ check, binding, editions }) => ({
        check,
        engine: { name: binding.engine },
        edition: binding.edition,
        latest: editions.latest,
      })),
    "projection-problems": engineProblemsOf({ runs }),
  };
  const findings = runs.flatMap(({ hits, mechanism }) =>
    hits.map((hit): RaisedFinding => {
      const finding = { ...hit, mechanism };
      return { finding, party: partyOf({ finding }) };
    }),
  );
  const measurements = runMeasurementsOf({ ...request, selected });
  const unmeasured = [
    ...unmeasuredCarriedRecords({
      records: records.records,
      base: records.base,
      touched: request.touched,
    }),
    ...engineUnmeasuredOf({ runs, selected, tracked: request.tracked }),
  ];
  const answering = request.answer({
    ...request,
    records: records.records,
    findings,
    measurements,
    readComparison: () =>
      createComparisonEvidence({
        ...request,
        status,
        unmeasured,
        selected,
        measurements,
      }),
  });
  if (answering.outcome === "failed") return answering;
  return reportAfterAnswering({
    ...request,
    answering: answering.value,
    status,
    unmeasured,
  });
};

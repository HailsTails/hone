import type { CheckFinding } from "../../domain/finding/governance.ts";
import { qualifiedCheckAddressOf } from "../../domain/language-layer/check-address.ts";
import {
  listUndeclaredForms,
  type UndeclaredForm,
} from "../../domain/language-layer/recipe-examples.ts";
import type {
  CheckEngines,
  HeldCheck,
  RuleContent,
} from "../../domain/language-layer/rule-content.ts";
import type {
  CheckAddress,
  SymptomAddress,
} from "../../domain/language-layer/symptom-catalogue.ts";
import type { Answering, FindingAssessment } from "../../domain/records/answering/answering.ts";
import type { DebtComparisonEvidence } from "../../domain/records/answering/debt-comparison.ts";
import { mapDebtCountsToNotes } from "../../domain/records/answering/debt-counts.ts";
import { mapUnreportedToEditioned } from "../../domain/records/answering/unreported-editions.ts";
import { mapPlacedRecordsToCarriedListings } from "../../domain/records/hone-records/carried-listings.ts";
import type { RecordsReading } from "../../domain/records/hone-records/hone-record.ts";
import { isPackageName } from "../../domain/records/hone-records/package-name.ts";
import { mapPlacedRecordsToDebts } from "../../domain/records/hone-records/placed-debt.ts";
import {
  createCarriedJudgement,
  unmeasuredCarriedRecords,
} from "../../domain/records/measurement/records-unmeasured.ts";
import type {
  AssessmentLeftElsewhere,
  CheckForfeiture,
  FileNotInGit,
  OverrideStanding,
  RunAssessment,
  RunReport,
  StaleEntry,
  VendoredChangesUnmeasured,
} from "../../domain/report/run-report.ts";
import type { BaseRevisionAvailability } from "../../domain/repository/base-revision-availability.ts";
import {
  mapFixtureFilesToFolders,
  type UnmatchedFixture,
} from "../../domain/repository/fixture-files.ts";
import { excludeProjectionOutputs } from "../../domain/repository/projection-outputs.ts";
import type { RenamedPaths } from "../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import {
  mapTouchedSetToBaseJudgement,
  type TouchedSet,
} from "../../domain/repository/touched-set.ts";
import type { VendoredChanges } from "../../domain/repository/vendored-changes.ts";
import { mapVendoredFilesToFolders } from "../../domain/repository/vendored-files.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/rule-set-facts.ts";
import { ownedNameText } from "../../domain/rule-set/rule-set-identity.ts";
import type { CheckBinding } from "../../domain/runner/check-binding.ts";
import type { LandingEscape } from "../../domain/runner/landing-escape.ts";
import type { AssessingRun } from "../../domain/settings/assessment.ts";
import type { GeneratedFiles } from "../../domain/settings/conventions.ts";
import type { FolderFixtures } from "../../domain/settings/folder-fixtures.ts";
import { mapListedAddressToCheckAddress } from "../../domain/settings/listed-address.ts";
import type { SettingsNote } from "../../domain/settings/settings-note.ts";
import type { VendoredFolder } from "../../domain/settings/vendored.ts";
import type { NamedEngineRun } from "../ports/engine/engine-run.ts";
import {
  engineProblemsOf,
  listUnmeasuredEngines,
  createRunMeasurements,
  type SelectedEngineCheck,
} from "./engines/engine-states.ts";
import type { NamedSettingsReading } from "./settings/read-settings.ts";

type ReportInputs = {
  readonly content: Pick<RuleContent, "symptom" | "namedBans" | "checks" | "recipes" | "check">;
  readonly engines: CheckEngines<HeldCheck>;
  readonly excluded: readonly RepoPath[];
  readonly fixtures: readonly FolderFixtures[];
  readonly fixtureFiles: readonly RepoPath[];
  readonly vendored: readonly VendoredFolder[];
  readonly vendoredFiles: readonly RepoPath[];
  readonly notInGit: readonly FileNotInGit[];
  readonly generated: readonly GeneratedFiles[];
  readonly notes: readonly SettingsNote[];
  readonly records: RecordsReading;
  readonly touched: TouchedSet;
  readonly changed: ReadonlySet<RepoPath>;
  readonly renamed: RenamedPaths;
  readonly tracked: readonly RepoPath[];
  readonly unmatchedExcludes: readonly RepoPath[];
  readonly unmatchedFixtures: readonly UnmatchedFixture[];
  readonly nestedRepositories: readonly RepoPath[];
  readonly available: readonly CheckAddress[];
  readonly leftElsewhere: readonly CheckAddress[];
  readonly vendoredReaders: readonly CheckAddress[];
  readonly readVendoredChanges: () => VendoredChanges;
};

const mapFindingsToSymptoms = (request: {
  readonly engines: CheckEngines<HeldCheck>;
  readonly findings: readonly CheckFinding[];
}): readonly SymptomAddress[] => {
  const held = request.findings.flatMap((finding): readonly SymptomAddress[] => {
    const check = request.engines.checkOnEngine(finding);
    return check.outcome === "ok" ? [check.value.symptom] : [];
  });
  return [...Map.groupBy(held, ownedNameText).values()].flatMap((group) => group.slice(0, 1));
};

const createForfeitureAssessment = (request: ReportInputs): readonly RunAssessment[] => {
  const debts = mapPlacedRecordsToDebts(request.records.records).length;
  switch (mapTouchedSetToBaseJudgement({ touched: request.touched })) {
    case "in-this-run":
      return [];
    case "left-to-another-run":
      return [{ concern: "forfeiture", assessedBy: "elsewhere", debts }];
    case "left-to-a-later-change":
      return [{ concern: "forfeiture", assessedBy: "later-change", debts }];
  }
};

const createCarriedStandingAssessment = (
  request: ReportInputs,
): readonly AssessmentLeftElsewhere[] => {
  const judgement = createCarriedJudgement({
    records: request.records.records,
    base: request.records.base,
    touched: request.touched,
  });
  return judgement.judgement === "left-elsewhere"
    ? [{ concern: "carried-standing", assessedBy: "elsewhere", carried: judgement.carried }]
    : [];
};

const createTypedChecksAssessment = (request: ReportInputs): readonly AssessmentLeftElsewhere[] =>
  request.leftElsewhere.length === 0
    ? []
    : [{ concern: "typed-checks", assessedBy: "elsewhere", checks: request.leftElsewhere }];

const readVendoredBase = (
  request: Pick<ReportInputs, "vendoredReaders" | "readVendoredChanges">,
): BaseRevisionAvailability | undefined => {
  if (request.vendoredReaders.length === 0) return undefined;
  const changes = request.readVendoredChanges();
  return changes.measured === "yes" ? undefined : changes.base;
};

const createVendoredChangesAssessment = (
  request: ReportInputs,
): readonly AssessmentLeftElsewhere[] =>
  readVendoredBase(request)?.state === "not-given"
    ? [
        {
          concern: "vendored-changes",
          assessedBy: "elsewhere",
          checks: request.vendoredReaders,
        },
      ]
    : [];

const listUnmeasuredVendoredChanges = (
  request: Pick<ReportInputs, "vendoredReaders" | "readVendoredChanges">,
): readonly VendoredChangesUnmeasured[] => {
  const base = readVendoredBase(request);
  return base === undefined || base.state === "not-given"
    ? []
    : [{ kind: "vendored-changes-unmeasured", base }];
};

const createRunAssessments = (request: ReportInputs): readonly RunAssessment[] => [
  ...createForfeitureAssessment(request),
  ...createCarriedStandingAssessment(request),
  ...createTypedChecksAssessment(request),
  ...createVendoredChangesAssessment(request),
];

type ReportStatus = Pick<
  RunReport,
  "not-adopted" | "not-run" | "editions" | "forfeitures" | "projection-problems"
>;

const mapBindingToConfinedPackageNotes = (binding: CheckBinding): readonly SettingsNote[] => {
  if (
    binding.ruleSet !== TOOL_RULE_SET ||
    binding.address !== "outside-import-past-a-boundary#import-or-require"
  ) {
    return [];
  }
  const packages = binding.settingValues["confinedOutsideDependencies"];
  if (packages === undefined || packages.kind !== "text-list") return [];
  return packages.value
    .filter((name) => !isPackageName(name))
    .map((name) => ({ kind: "invalid-confined-package", name }));
};

const mapChecksToFormNotes = (checks: RuleContent["checks"]): readonly SettingsNote[] =>
  checks.flatMap((check) =>
    check.forms.flatMap((form): readonly SettingsNote[] =>
      "missing" in form
        ? [
            {
              kind: "form-without-a-fix",
              check: qualifiedCheckAddressOf({ check }),
              form: form.name,
            },
          ]
        : [],
    ),
  );

const mapUndeclaredFormToNote = (undeclared: UndeclaredForm): SettingsNote => {
  const { check, form } = undeclared.answered;
  return {
    kind: "example-form-undeclared",
    recipe: ownedNameText(undeclared.recipe),
    example: undeclared.example,
    check: qualifiedCheckAddressOf({ check }),
    form,
  };
};

const createRunReport = (
  request: ReportInputs & {
    readonly answering: Answering;
    readonly status: ReportStatus;
    readonly runs: readonly NamedEngineRun[];
    readonly unmeasured: RunReport["unmeasured"];
    readonly bindings: readonly CheckBinding[];
  },
): RunReport => {
  const { answering, engines, records, runs } = request;
  return {
    ...request.status,
    excluded: request.excluded,
    fixtures: mapFixtureFilesToFolders({ files: request.fixtureFiles, fixtures: request.fixtures }),
    vendored: mapVendoredFilesToFolders({
      files: request.vendoredFiles,
      vendored: request.vendored,
    }),
    "nested-repositories": request.nestedRepositories,
    "not-in-git": request.notInGit,
    findings: answering.findings,
    answered: answering.answered,
    held: answering.held,
    available: request.available,
    stale: [
      ...answering.stale.map((record): StaleEntry => ({ kind: "record", record })),
      ...request.unmatchedExcludes.map((exclude): StaleEntry => ({ kind: "exclude", exclude })),
      ...answering.lacking.map((lacking): StaleEntry => ({ kind: "lacking-binding", lacking })),
      ...answering.unreported.map((unreported): StaleEntry => ({
        kind: "unreported-binding",
        unreported: mapUnreportedToEditioned({ unreported, bindings: request.bindings }),
      })),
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
    assessment: createRunAssessments(request),
    "settings-notes": [
      ...request.notes,
      ...request.bindings.flatMap(mapBindingToConfinedPackageNotes),
      ...mapChecksToFormNotes(request.content.checks),
      ...listUndeclaredForms(request).map(mapUndeclaredFormToNote),
      ...request.unmatchedFixtures.map((unmatched): SettingsNote => ({
        kind: "unmatched-fixture",
        ...unmatched,
      })),
    ],
    "record-notes": [...records.notes, ...mapDebtCountsToNotes({ counts: answering.debtCounts })],
    carried: mapPlacedRecordsToCarriedListings({ records: records.records }),
    symptoms: mapFindingsToSymptoms({ engines, findings: answering.findings }),
  };
};

const mapTouchedSetToOverrideStanding = (request: {
  readonly touched: TouchedSet;
}): OverrideStanding => {
  const judgement = mapTouchedSetToBaseJudgement(request);
  return judgement === "in-this-run" ? { standing: "applied" } : { standing: judgement };
};

const createCheckForfeitures = (request: {
  readonly selected: NamedSettingsReading["selection"]["selected"];
  readonly touched: TouchedSet;
}): readonly CheckForfeiture[] => {
  const standing = mapTouchedSetToOverrideStanding(request);
  return request.selected.flatMap((selected): readonly CheckForfeiture[] => {
    const { forfeiture, replaced } = selected;
    const check = mapListedAddressToCheckAddress(selected);
    if (replaced !== undefined) {
      return [{ check, forfeiture: replaced.forfeiture, standing: "replaced", by: replaced.by }];
    }
    return forfeiture === undefined ? [] : [{ check, forfeiture, ...standing }];
  });
};

export type RunReportRequest = Omit<ReportInputs, "leftElsewhere" | "vendoredReaders"> & {
  readonly typedChecks: AssessingRun | undefined;
  readonly selection: NamedSettingsReading["selection"];
  readonly answer: FindingAssessment;
  readonly runs: readonly NamedEngineRun[];
  readonly landing: readonly LandingEscape[];
};

export type ReportSettings = Pick<
  RunReportRequest,
  "selection" | "excluded" | "fixtures" | "vendored" | "generated" | "notes" | "available"
>;

export const mapSettingsToReportSettings = (request: {
  readonly settings: NamedSettingsReading;
}): ReportSettings => ({
  selection: request.settings.selection,
  excluded: request.settings.selection.excluded,
  fixtures: request.settings.conventions.fixtures,
  vendored: request.settings.conventions.vendored,
  generated: request.settings.conventions.generated,
  notes: request.settings.notes,
  available: request.settings.available,
});

type SelectedChecks = RunReportRequest["selection"]["selected"];

const listChecksLeftElsewhere = (request: {
  readonly selected: SelectedChecks;
  readonly typedChecks: AssessingRun | undefined;
}): SelectedChecks =>
  request.typedChecks === "elsewhere"
    ? request.selected.filter(({ binding }) => binding.typeNeed === "needs-types")
    : [];

const listVendoredReaders = (
  request: Pick<RunReportRequest["selection"], "selected">,
): readonly CheckAddress[] =>
  request.selected
    .filter(({ binding }) => binding.conventions?.includes("vendored"))
    .map(mapListedAddressToCheckAddress);

type ComparedCheck = SelectedEngineCheck & Pick<CheckBinding, "ruleSet">;

const createComparisonCoverage = (request: {
  readonly runs: readonly NamedEngineRun[];
  readonly selected: readonly ComparedCheck[];
}): DebtComparisonEvidence["coverage"] => {
  const outputs = new Set(request.runs.flatMap(({ comparedOutputs }) => comparedOutputs));
  const scoped = request.runs.flatMap(({ engine, coverage }) =>
    coverage.kind === "scoped" ? [{ engine, ...coverage }] : [],
  );
  const candidates = new Map(
    scoped.map(({ engine, candidateFiles }) => [
      engine,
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
        pairs: request.selected.flatMap(({ address: check, engine, ruleSet }) =>
          (candidates.get(engine) ?? []).map((file) => ({ check, file, ruleSet })),
        ),
        inapplicable: scoped.flatMap(({ inapplicable }) => inapplicable),
      };
};

const createComparisonEvidence = (
  request: RunReportRequest & {
    readonly status: ReportStatus;
    readonly unmeasured: RunReport["unmeasured"];
    readonly selected: readonly ComparedCheck[];
    readonly leftElsewhere: NonNullable<DebtComparisonEvidence["leftElsewhere"]>;
  },
): DebtComparisonEvidence => {
  return {
    base: request.records.base,
    checks: request.selected.map(({ address }) => address),
    coverage: createComparisonCoverage({ runs: request.runs, selected: request.selected }),
    leftElsewhere: request.leftElsewhere,
    measured: request.runs.flatMap(({ measured }) => measured),
    exceptions: request.runs.flatMap(({ nativeExceptions }) => nativeExceptions),
    landing: request.landing,
    changed: request.changed,
    renamed: request.renamed,
    projection:
      request.status["projection-problems"].length === 0 && request.unmeasured.length === 0
        ? "current"
        : "unmeasured",
  };
};

const createReportStatus = (request: RunReportRequest): ReportStatus => {
  const { runs, selection } = request;
  return {
    "not-adopted": selection.notAdopted.map(mapListedAddressToCheckAddress),
    "not-run": selection.notRun.map(mapListedAddressToCheckAddress),
    editions: selection.selected
      .filter(({ editions }) => editions.declared.length > 1)
      .map(({ address, binding, editions }) => ({
        check: mapListedAddressToCheckAddress({ address }),
        engine: { name: binding.engine },
        edition: binding.edition,
        latest: editions.latest,
      })),
    forfeitures: createCheckForfeitures({ selected: selection.selected, touched: request.touched }),
    "projection-problems": engineProblemsOf({ runs }),
  };
};

export const createNamedRunReport = (request: RunReportRequest): RunReport => {
  const { records, runs, selection } = request;
  const selected = selection.selected.map(({ binding }) => binding);
  const left = listChecksLeftElsewhere({ ...request, selected: selection.selected });
  const leftElsewhere = left.map(mapListedAddressToCheckAddress);
  const runHere = selection.selected
    .filter((check) => !left.includes(check))
    .map(({ binding }) => binding);
  const status = createReportStatus(request);
  const findings = runs.flatMap(({ hits, engine }) =>
    hits.map((hit): CheckFinding => ({ ...hit, engine })),
  );
  const measurements = createRunMeasurements({ ...request, selected });
  const vendoredReaders = listVendoredReaders(selection);
  const unmeasured = [
    ...unmeasuredCarriedRecords({
      records: records.records,
      base: records.base,
      touched: request.touched,
    }),
    ...listUnmeasuredVendoredChanges({ ...request, vendoredReaders }),
    ...listUnmeasuredEngines({ runs, selected: runHere, tracked: request.tracked }),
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
        leftElsewhere: left.map(({ binding }) => binding.address),
      }),
  });
  return createRunReport({
    ...request,
    answering,
    status,
    unmeasured,
    leftElsewhere,
    vendoredReaders,
    bindings: selected,
  });
};

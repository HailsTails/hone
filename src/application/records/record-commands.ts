import type { CheckFinding, NamedGovernedRun } from "../../domain/finding/governance.ts";
import type { CheckEngines } from "../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import { filterInlineDisables } from "../../domain/records/answering/answering.ts";
import {
  type CheckTotal,
  mapTotalsToIncreased,
} from "../../domain/records/answering/check-totals.ts";
import { mapAnsweredToObservedDebt } from "../../domain/records/answering/debt-standing.ts";
import { createFindingCounts } from "../../domain/records/answering/finding-counts.ts";
import { type DebtOutcome, debtOutcomesOf } from "../../domain/records/debt/debt-effects.ts";
import { createDebtSites, inSiteOrder } from "../../domain/records/debt/debt-sites.ts";
import { createNativeDebtSites } from "../../domain/records/debt/native-debt-sites.ts";
import { prunableDebtOf } from "../../domain/records/debt/prunable-debt.ts";
import { mapReportToPrunableRecords } from "../../domain/records/debt/prunable-records.ts";
import type { PruneOutcome } from "../../domain/records/debt/prune-outcome.ts";
import type { RecordedDebtEffects } from "../../domain/records/debt/recorded-debt-effects.ts";
import {
  createRecountedDebt,
  createUnraisedDebt,
  type RecountedDebt,
} from "../../domain/records/debt/recounted-debt.ts";
import type { HoneRecordsFailure } from "../../domain/records/hone-records-failure.ts";
import type {
  RecordPlace,
  RecordsAtBase,
  RecordsDocument,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import type {
  RecordAddition,
  RecordRecount,
  RecordRepointing,
  RecordsEdit,
} from "../../domain/records/hone-records/records-edit.ts";
import { createNamedRecordsFileUnderRoot } from "../../domain/records/hone-records/records-layout.ts";
import { symptomNameOf } from "../../domain/records/record-address.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import type {
  BaseRequired,
  RevisionWithoutMergeBase,
} from "../../domain/repository/base-refusal.ts";
import type { BaseRevisionAvailability } from "../../domain/repository/base-revision-availability.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { Result } from "../../domain/result.ts";
import type { CheckMeasurement } from "../../domain/runner/check-observations.ts";
import type { AuthoriseIntent, AuthoriseOutcome, AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditFailure, RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import type { RecordsSource } from "../ports/records/records-source.ts";
import type { RecordsStore, RecordsUnwritable } from "../ports/records/records-store.ts";
import { type AuthorisingPorts, authorisingOf } from "./authorising.ts";
import { createEvidenceRepointing, type EvidenceRepointingPorts } from "./evidence-repointing.ts";
import { createRecordsEdit, type RecordsEditStep } from "./records-edit-steps.ts";

export type RecordCommandFailure =
  | HoneRecordsFailure
  | RecordsUnwritable
  | BaseRequired
  | RevisionWithoutMergeBase
  | { readonly kind: "git-failed"; readonly detail: string };

export type RecordDebtPorts = {
  readonly catalogue: SymptomCatalogue;
  readonly engines: CheckEngines;
  readonly source: Pick<RecordsSource, "read">;
  readonly store: RecordsStore;
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
  readonly recordsEditor: Pick<
    RecordsEditor,
    | "documentsWithAdded"
    | "documentsWithRepointed"
    | "mapRecountsToDocuments"
    | "documentsWithRemoved"
  >;
};

export type RecordDebtRequest = {
  readonly report: Pick<
    RunReport,
    "findings" | "answered" | "unrecorded" | "stale" | "debtCounts" | "debtFindingCounts"
  >;
  readonly runs: readonly NamedGovernedRun[];
  readonly touched: TouchedSet;
  readonly changed: ReadonlySet<RepoPath>;
  readonly totals: readonly CheckTotal[];
  readonly baselined: readonly CheckMeasurement[];
  readonly moved: readonly RecordRepointing[];
  readonly leave: readonly RepoPath[];
};

export type PruneDebtPorts = {
  readonly source: Pick<RecordsSource, "read">;
  readonly store: RecordsStore;
  readonly recordsEditor: Pick<
    RecordsEditor,
    "documentsWithAdded" | "mapRecountsToDocuments" | "documentsWithRemoved"
  >;
};

export type AuthorisePorts = AuthorisingPorts &
  EvidenceRepointingPorts & {
    readonly catalogue: SymptomCatalogue;
    readonly source: Pick<RecordsSource, "read">;
    readonly store: RecordsStore;
  };

type Documented = {
  readonly ports: AuthorisePorts;
  readonly documents: readonly RecordsDocument[];
};

type Commanded<Value> = Result<Value, RecordCommandFailure>;

const NO_OUTCOMES: Commanded<readonly DebtOutcome[]> = { outcome: "ok", value: [] };

const UNMEASURED_BASE: RecordsAtBase = { measured: "no", base: { state: "not-given" } };

const documentsOf = (request: {
  readonly source: Pick<RecordsSource, "read">;
}): Commanded<readonly RecordsDocument[]> => {
  const read = request.source.read();
  return read.outcome === "failed"
    ? { outcome: "failed", error: { kind: "records-folder", failure: read.error } }
    : read;
};

const mapUnmeasuredBaseToFailure = (request: {
  readonly base: BaseRevisionAvailability;
}): RecordCommandFailure => {
  const { base } = request;
  switch (base.state) {
    case "not-given":
      return { kind: "base-required" };
    case "git-failed":
      return { kind: "git-failed", detail: base.gitMessage };
    case "without-merge-base":
      return { kind: "revision-without-merge-base", revision: base.revision };
  }
};

const mapUnmeasuredBaseToCommanded = (request: {
  readonly base: BaseRevisionAvailability;
}): Commanded<never> => ({ outcome: "failed", error: mapUnmeasuredBaseToFailure(request) });

const heldDebtOf = (request: {
  readonly ports: RecordDebtPorts;
  readonly documents: readonly RecordsDocument[];
}): Commanded<RecordsReading> => {
  const reading = request.ports.recordsReader.recordsReadingOf({
    documents: request.documents,
    catalogue: request.ports.catalogue,
    base: UNMEASURED_BASE,
  });
  return reading.outcome === "failed"
    ? { outcome: "failed", error: { kind: "records-documents", refusals: reading.error } }
    : reading;
};

const createAddition = (request: {
  readonly outcome: Extract<DebtOutcome, { readonly effect: "recorded" }>;
}): Commanded<readonly RecordAddition[]> => {
  const { ruleSet } = request.outcome;
  const file = createNamedRecordsFileUnderRoot({
    ruleSet,
    kind: "debt",
    name: symptomNameOf({ address: request.outcome.address }),
  });
  return file.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "records-folder", failure: file.error },
      }
    : {
        outcome: "ok",
        value: [
          {
            file: file.value,
            entry: {
              answers: request.outcome.address,
              file: request.outcome.file,
              findings: request.outcome.findings,
              ...(request.outcome.held === undefined ? {} : { held: request.outcome.held }),
            },
          },
        ],
      };
};

const additionsOf = (request: {
  readonly outcomes: readonly DebtOutcome[];
}): Commanded<readonly RecordAddition[]> => {
  const additions = request.outcomes.flatMap((outcome) =>
    outcome.effect === "recorded" ? [createAddition({ outcome })] : [],
  );
  const failed = additions.find((addition) => addition.outcome === "failed");
  return (
    failed ?? {
      outcome: "ok",
      value: additions.flatMap((addition) => (addition.outcome === "ok" ? addition.value : [])),
    }
  );
};

const mapRecountedToRecounts = (request: {
  readonly recounted: readonly RecountedDebt[];
}): readonly RecordRecount[] =>
  request.recounted.flatMap((recounted) =>
    "findings" in recounted
      ? [
          {
            place: recounted.place,
            findings: recounted.findings,
            ...(recounted.held === undefined ? {} : { held: recounted.held }),
          },
        ]
      : [],
  );

const mapRecountedToCheckRecords = (request: {
  readonly recounted: readonly RecountedDebt[];
}): { readonly additions: readonly RecordAddition[]; readonly places: readonly RecordPlace[] } => {
  const replaced = request.recounted.flatMap((recounted) =>
    "checks" in recounted ? [recounted] : [],
  );
  return {
    additions: replaced.flatMap(({ place, debt, checks }) =>
      checks.map(({ check, findings, held }) => ({
        file: place.file,
        entry: {
          answers: check,
          file: debt.file,
          findings,
          ...(held === undefined ? {} : { held }),
          ...(debt.note === undefined ? {} : { note: debt.note }),
        },
      })),
    ),
    places: replaced.map(({ place }) => place),
  };
};

const mapDocumentsToEdit = (request: {
  readonly edited: Result<readonly RecordsDocument[], RecordsEditFailure>;
}): Result<RecordsEdit, RecordsEditFailure> =>
  request.edited.outcome === "failed"
    ? request.edited
    : { outcome: "ok", value: { write: request.edited.value, remove: [] } };

const createRepointStep =
  (request: {
    readonly editor: Pick<RecordsEditor, "documentsWithRepointed">;
    readonly repointings: readonly RecordRepointing[];
  }): RecordsEditStep =>
  ({ documents }) =>
    mapDocumentsToEdit({
      edited: request.editor.documentsWithRepointed({
        documents,
        repointings: request.repointings,
      }),
    });

const createRecountStep =
  (request: {
    readonly editor: Pick<RecordsEditor, "mapRecountsToDocuments">;
    readonly recounted: readonly RecountedDebt[];
  }): RecordsEditStep =>
  ({ documents }) =>
    mapDocumentsToEdit({
      edited: request.editor.mapRecountsToDocuments({
        documents,
        recounts: mapRecountedToRecounts(request),
      }),
    });

const createAddStep =
  (request: {
    readonly editor: Pick<RecordsEditor, "documentsWithAdded">;
    readonly additions: readonly RecordAddition[];
  }): RecordsEditStep =>
  ({ documents }) =>
    mapDocumentsToEdit({
      edited: request.editor.documentsWithAdded({ documents, additions: request.additions }),
    });

const createRemoveStep =
  (request: {
    readonly editor: Pick<RecordsEditor, "documentsWithRemoved">;
    readonly places: readonly RecordPlace[];
  }): RecordsEditStep =>
  ({ documents }) =>
    request.editor.documentsWithRemoved({ documents, places: request.places });

const createAddSteps = (request: {
  readonly editor: Pick<RecordsEditor, "documentsWithAdded">;
  readonly additions: readonly RecordAddition[];
}): readonly RecordsEditStep[] => (request.additions.length === 0 ? [] : [createAddStep(request)]);

const createRemoveSteps = (request: {
  readonly editor: Pick<RecordsEditor, "documentsWithRemoved">;
  readonly places: readonly RecordPlace[];
}): readonly RecordsEditStep[] => (request.places.length === 0 ? [] : [createRemoveStep(request)]);

const writeDebtEdits = (request: {
  readonly ports: Pick<RecordDebtPorts, "store" | "recordsEditor">;
  readonly documents: readonly RecordsDocument[];
  readonly additions: readonly RecordAddition[];
  readonly repointings: readonly RecordRepointing[];
  readonly recounted: readonly RecountedDebt[];
}): Commanded<void> => {
  if (
    request.additions.length === 0 &&
    request.repointings.length === 0 &&
    request.recounted.length === 0
  ) {
    return { outcome: "ok", value: undefined };
  }
  const editor = request.ports.recordsEditor;
  const checkRecords = mapRecountedToCheckRecords({ recounted: request.recounted });
  const edit = createRecordsEdit({
    documents: request.documents,
    steps: [
      createRepointStep({ editor, repointings: request.repointings }),
      createRecountStep({ editor, recounted: request.recounted }),
      createAddStep({ editor, additions: [...request.additions, ...checkRecords.additions] }),
      ...createRemoveSteps({ editor, places: checkRecords.places }),
    ],
  });
  return edit.outcome === "failed" ? edit : request.ports.store.apply({ edit: edit.value });
};

const listDebtFindings = (request: {
  readonly report: Pick<RecordDebtRequest["report"], "findings" | "answered">;
}): readonly CheckFinding[] => [
  ...request.report.findings,
  ...mapAnsweredToObservedDebt({ answered: request.report.answered }).flatMap(({ finding, by }) =>
    by.some(({ record }) => record.kind === "debt") ? [] : [finding],
  ),
];

const mapRunToOutcomes = (request: {
  readonly ports: RecordDebtPorts;
  readonly run: RecordDebtRequest;
  readonly documents: readonly RecordsDocument[];
  readonly debtFindings: readonly CheckFinding[];
}): Commanded<readonly DebtOutcome[]> => {
  const held = heldDebtOf(request);
  if (held.outcome === "failed") {
    return held;
  }
  const { touched } = request.run;
  if (touched.measured === "no") {
    return mapUnmeasuredBaseToCommanded({ base: touched.base });
  }
  const { engines } = request.ports;
  const { report, runs } = request.run;
  const siteCounts = {
    counts: report.debtFindingCounts,
    inlineExceptions: createFindingCounts({ findings: filterInlineDisables(report.unrecorded) }),
  };
  const natives = createNativeDebtSites({
    ...siteCounts,
    engines,
    unrecorded: report.unrecorded,
    runs,
  });
  const findings = createDebtSites({
    ...siteCounts,
    engines,
    findings: request.debtFindings,
    runs,
  });
  return {
    outcome: "ok",
    value: debtOutcomesOf({
      sites: inSiteOrder({ sites: [...natives.recordable, ...findings.recordable] }),
      unrecordable: [...findings.unrecordable, ...natives.unrecordable],
      records: held.value.records,
      leave: request.run.leave,
      touched,
      changed: request.run.changed,
      totals: request.run.totals,
    }),
  };
};

export const recordDebt = (request: {
  readonly ports: RecordDebtPorts;
  readonly run: RecordDebtRequest;
}): Commanded<RecordedDebtEffects> => {
  const { ports, run } = request;
  const recounted = createRecountedDebt(run);
  const unraised = createUnraisedDebt(run);
  const increased = mapTotalsToIncreased(run.totals);
  const debtFindings = listDebtFindings({ report: run.report });
  const hasSites = debtFindings.length > 0 || run.report.unrecorded.length > 0;
  if (!hasSites && run.moved.length === 0 && recounted.length === 0) {
    return { outcome: "ok", value: { outcomes: [], recounted, unraised, increased } };
  }
  const documents = documentsOf(ports);
  if (documents.outcome === "failed") {
    return documents;
  }
  const outcomes = hasSites
    ? mapRunToOutcomes({ ports, run, documents: documents.value, debtFindings })
    : NO_OUTCOMES;
  if (outcomes.outcome === "failed") {
    return outcomes;
  }
  const additions = additionsOf({ outcomes: outcomes.value });
  if (additions.outcome === "failed") {
    return additions;
  }
  const stored = writeDebtEdits({
    ports,
    documents: documents.value,
    additions: additions.value,
    repointings: run.moved,
    recounted,
  });
  return stored.outcome === "failed"
    ? stored
    : { outcome: "ok", value: { outcomes: outcomes.value, recounted, unraised, increased } };
};

export const pruneDebt = (request: {
  readonly ports: PruneDebtPorts;
  readonly report: Pick<RunReport, "paid" | "stale" | "forfeited" | "debtCounts">;
  readonly touched: TouchedSet;
  readonly baselined: readonly CheckMeasurement[];
}): Commanded<Pick<PruneOutcome, "debts" | "records">> => {
  const { ports } = request;
  const removed = prunableDebtOf(request);
  const records = mapReportToPrunableRecords(request);
  const recounted = createRecountedDebt(request);
  const unraised = createUnraisedDebt(request);
  const pruned = { debts: { removed, recounted, unraised }, records };
  if (removed.length === 0 && recounted.length === 0 && records.length === 0) {
    return { outcome: "ok", value: pruned };
  }
  const documents = documentsOf(ports);
  if (documents.outcome === "failed") {
    return documents;
  }
  const editor = ports.recordsEditor;
  const checkRecords = mapRecountedToCheckRecords({ recounted });
  const places = [
    ...removed.map(({ place }) => place),
    ...records.map(({ placed }) => placed.place),
    ...checkRecords.places,
  ];
  const edit = createRecordsEdit({
    documents: documents.value,
    steps: [
      createRecountStep({ editor, recounted }),
      ...createAddSteps({ editor, additions: checkRecords.additions }),
      createRemoveStep({ editor, places }),
    ],
  });
  if (edit.outcome === "failed") {
    return edit;
  }
  const stored = ports.store.apply({ edit: edit.value });
  return stored.outcome === "failed" ? stored : { outcome: "ok", value: pruned };
};

const addLocation = (
  command: Documented & { readonly request: AuthoriseRequest },
): Commanded<AuthoriseOutcome> => {
  const { ports } = command;
  const authorising = authorisingOf({
    recordsReader: ports.recordsReader,
    recordsEditor: ports.recordsEditor,
    request: command.request,
    documents: command.documents,
    catalogue: ports.catalogue,
  });
  if (authorising.outcome === "failed") {
    return authorising;
  }
  const outcome: AuthoriseOutcome = { intent: "add", authorising: authorising.value };
  if (authorising.value.judged !== "accepted") {
    return { outcome: "ok", value: outcome };
  }
  const stored = ports.store.apply({ edit: authorising.value.edit });
  return stored.outcome === "failed" ? stored : { outcome: "ok", value: outcome };
};

const repointLocation = (
  command: Documented & { readonly request: AuthoriseRequest },
): Commanded<AuthoriseOutcome> => {
  const { ports } = command;
  const repointing = createEvidenceRepointing({
    recordsReader: ports.recordsReader,
    recordsEditor: ports.recordsEditor,
    request: command.request,
    documents: command.documents,
    catalogue: ports.catalogue,
  });
  if (repointing.outcome === "failed") {
    return repointing;
  }
  const outcome: AuthoriseOutcome = { intent: "repoint", repointing: repointing.value };
  if (repointing.value.judged !== "repointed") {
    return { outcome: "ok", value: outcome };
  }
  const stored = ports.store.apply({ edit: repointing.value.edit });
  return stored.outcome === "failed" ? stored : { outcome: "ok", value: outcome };
};

export const authoriseOf = (command: {
  readonly ports: AuthorisePorts;
  readonly intent: AuthoriseIntent;
  readonly request: AuthoriseRequest;
}): Commanded<AuthoriseOutcome> => {
  const documents = documentsOf(command.ports);
  if (documents.outcome === "failed") {
    return documents;
  }
  const documented = { ...command, documents: documents.value };
  switch (command.intent) {
    case "add":
      return addLocation(documented);
    case "repoint":
      return repointLocation(documented);
  }
};

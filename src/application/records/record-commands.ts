import type { CheckFinding, NamedGovernedRun } from "../../domain/finding/governance.ts";
import type { CheckEngines } from "../../domain/language-layer/rule-content.ts";
import {
  type CheckTotal,
  mapTotalsToIncreased,
} from "../../domain/records/answering/check-totals.ts";
import { mapAnsweredToObservedDebt } from "../../domain/records/answering/debt-standing.ts";
import { type DebtOutcome, debtOutcomesOf } from "../../domain/records/debt/debt-effects.ts";
import { createDebtSites, inSiteOrder } from "../../domain/records/debt/debt-sites.ts";
import { createNativeDebtSites } from "../../domain/records/debt/native-debt-sites.ts";
import { createPrunableDebt } from "../../domain/records/debt/prunable-debt.ts";
import { mapStaleToPrunableRecords } from "../../domain/records/debt/prunable-records.ts";
import type { PruneOutcome } from "../../domain/records/debt/prune-outcome.ts";
import type { RecordedDebtEffects } from "../../domain/records/debt/recorded-debt-effects.ts";
import {
  createRecountedDebt,
  type RecountedDebt,
} from "../../domain/records/debt/recounted-debt.ts";
import type { PlacedRecord, RecordPlace } from "../../domain/records/hone-records/hone-record.ts";
import type { HoneRecordsFailure } from "../../domain/records/hone-records/hone-records-failure.ts";
import { mapPlacedRecordsToDebtHolding } from "../../domain/records/hone-records/placed-debt.ts";
import {
  mapAdditionsToDocuments,
  mapRecountsToDocuments,
  mapRemovalsToEdit,
  mapRepointingsToDocuments,
  type RecordAddition,
  type RecordRecount,
  type RecordRepointing,
  type RecordsEdit,
} from "../../domain/records/hone-records/records-edit.ts";
import { createNamedRecordsFile } from "../../domain/records/hone-records/records-layout.ts";
import { symptomNameOf } from "../../domain/records/record-address.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import { mapStaleEntriesToRecords } from "../../domain/report/stale-records.ts";
import type { RevisionWithoutMergeBase } from "../../domain/repository/base-refusal.ts";
import type { BaseRevisionAvailability } from "../../domain/repository/base-revision-availability.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { GitFailedDetail } from "../../domain/repository/repository-failure.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseIntent, AuthoriseOutcome, AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsContent } from "../ports/records/records-reader.ts";
import type { HeldRecords, RecordsSource } from "../ports/records/records-source.ts";
import type { RecordsStore, RecordsUnwritable } from "../ports/records/records-store.ts";
import { type AuthorisingPorts, createAuthorising } from "./authorising.ts";
import { createEvidenceRepointing, type EvidenceRepointingPorts } from "./evidence-repointing.ts";
import { createRecordsEdit, type RecordsEditStep } from "./records-edit-steps.ts";

export type RecordCommandFailure =
  | HoneRecordsFailure
  | RecordsUnwritable
  | RevisionWithoutMergeBase
  | { readonly kind: "git-failed"; readonly detail: GitFailedDetail };

export type RecordDebtPorts = {
  readonly recordsFolder: RepoPath;
  readonly source: Pick<RecordsSource, "read">;
  readonly store: RecordsStore;
};

export type RecordDebtRequest = {
  readonly report: Pick<
    RunReport,
    "findings" | "answered" | "unrecorded" | "refused" | "debtCounts" | "debtFindingCounts"
  >;
  readonly runs: readonly NamedGovernedRun[];
  readonly engines: CheckEngines;
  readonly touched: TouchedSet;
  readonly totals: readonly CheckTotal[];
  readonly moved: readonly RecordRepointing[];
  readonly records: readonly PlacedRecord[];
  readonly leave: readonly RepoPath[];
};

export type PruneDebtPorts = {
  readonly source: Pick<RecordsSource, "read">;
  readonly store: RecordsStore;
};

export type AuthorisePorts = AuthorisingPorts &
  EvidenceRepointingPorts & {
    readonly content: RecordsContent;
    readonly source: Pick<RecordsSource, "read">;
    readonly store: RecordsStore;
  };

type Documented = {
  readonly ports: AuthorisePorts;
  readonly held: HeldRecords;
};

type Commanded<Value> = Result<Value, RecordCommandFailure>;

const NO_OUTCOMES: Commanded<readonly DebtOutcome[]> = { outcome: "ok", value: [] };

const readHeld = (request: {
  readonly source: Pick<RecordsSource, "read">;
}): Commanded<HeldRecords> => {
  const read = request.source.read();
  return read.outcome === "failed"
    ? { outcome: "failed", error: { kind: "records-folder", failure: read.error } }
    : read;
};

const mapUnresolvedBaseToCommanded = (request: {
  readonly base: BaseRevisionAvailability;
}): Commanded<undefined> => {
  const { base } = request;
  switch (base.state) {
    case "not-given":
      return { outcome: "ok", value: undefined };
    case "git-failed":
      return {
        outcome: "failed",
        error: { kind: "git-failed", detail: base.failure },
      };
    case "without-merge-base":
      return {
        outcome: "failed",
        error: { kind: "revision-without-merge-base", revision: base.revision },
      };
  }
};

const createAddition = (request: {
  readonly outcome: Extract<DebtOutcome, { readonly effect: "recorded" }>;
  readonly recordsFolder: RepoPath;
}): Commanded<readonly RecordAddition[]> => {
  const { ruleSet } = request.outcome;
  const file = createNamedRecordsFile({
    recordsFolder: request.recordsFolder,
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
            record: {
              kind: "debt",
              answers: request.outcome.address,
              file: request.outcome.file,
              findings: request.outcome.findings,
            },
          },
        ],
      };
};

const createAdditions = (request: {
  readonly outcomes: readonly DebtOutcome[];
  readonly recordsFolder: RepoPath;
}): Commanded<readonly RecordAddition[]> => {
  const { recordsFolder } = request;
  const additions = request.outcomes.flatMap((outcome) =>
    outcome.effect === "recorded" ? [createAddition({ outcome, recordsFolder })] : [],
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
    "findings" in recounted ? [{ place: recounted.place, findings: recounted.findings }] : [],
  );

const mapRecountedToCheckRecords = (request: {
  readonly recounted: readonly RecountedDebt[];
}): { readonly additions: readonly RecordAddition[]; readonly places: readonly RecordPlace[] } => {
  const replaced = request.recounted.flatMap((recounted) =>
    "checks" in recounted ? [recounted] : [],
  );
  return {
    additions: replaced.flatMap(({ place, debt, checks }) =>
      checks.map(({ check, findings }) => ({
        file: place.file,
        record: {
          kind: "debt",
          answers: check,
          file: debt.file,
          findings,
          ...(debt.note === undefined ? {} : { note: debt.note }),
        },
      })),
    ),
    places: replaced.map(({ place }) => place),
  };
};

const createRepointStep =
  (request: { readonly repointings: readonly RecordRepointing[] }): RecordsEditStep =>
  ({ documents }) => ({
    write: mapRepointingsToDocuments({ documents, repointings: request.repointings }),
    remove: [],
    removed: [],
  });

const createRecountStep =
  (request: { readonly recounted: readonly RecountedDebt[] }): RecordsEditStep =>
  ({ documents }) => ({
    write: mapRecountsToDocuments({ documents, recounts: mapRecountedToRecounts(request) }),
    remove: [],
    removed: [],
  });

const createAddStep =
  (request: { readonly additions: readonly RecordAddition[] }): RecordsEditStep =>
  ({ documents }) => ({
    write: mapAdditionsToDocuments({ documents, additions: request.additions }),
    remove: [],
    removed: [],
  });

const createRemoveStep =
  (request: { readonly places: readonly RecordPlace[] }): RecordsEditStep =>
  ({ documents }) =>
    mapRemovalsToEdit({ documents, places: request.places });

const createAddSteps = (request: {
  readonly additions: readonly RecordAddition[];
}): readonly RecordsEditStep[] => (request.additions.length === 0 ? [] : [createAddStep(request)]);

const createRemoveSteps = (request: {
  readonly places: readonly RecordPlace[];
}): readonly RecordsEditStep[] => (request.places.length === 0 ? [] : [createRemoveStep(request)]);

const writeEdit = (request: {
  readonly store: RecordsStore;
  readonly held: Pick<HeldRecords, "mapEditToWritten">;
  readonly edit: RecordsEdit;
}): Commanded<void> => {
  const written = request.held.mapEditToWritten({ edit: request.edit });
  return written.outcome === "failed" ? written : request.store.apply({ edit: written.value });
};

const writeDebtEdits = (request: {
  readonly ports: Pick<RecordDebtPorts, "store">;
  readonly held: HeldRecords;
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
  const checkRecords = mapRecountedToCheckRecords({ recounted: request.recounted });
  const edit = createRecordsEdit({
    documents: request.held.documents,
    steps: [
      createRepointStep({ repointings: request.repointings }),
      createRecountStep({ recounted: request.recounted }),
      createAddStep({ additions: [...request.additions, ...checkRecords.additions] }),
      ...createRemoveSteps({ places: checkRecords.places }),
    ],
  });
  return writeEdit({ store: request.ports.store, held: request.held, edit });
};

const listDebtFindings = (request: {
  readonly report: Pick<RecordDebtRequest["report"], "findings" | "answered">;
}): readonly CheckFinding[] => [
  ...request.report.findings,
  ...mapAnsweredToObservedDebt({ answered: request.report.answered }).flatMap(({ finding, by }) =>
    mapPlacedRecordsToDebtHolding(by) === "holds-debt" ? [] : [finding],
  ),
];

const mapRunToOutcomes = (request: {
  readonly ports: RecordDebtPorts;
  readonly run: RecordDebtRequest;
  readonly debtFindings: readonly CheckFinding[];
}): Commanded<readonly DebtOutcome[]> => {
  const { touched } = request.run;
  if (touched.measured === "no") {
    const resolved = mapUnresolvedBaseToCommanded({ base: touched.base });
    if (resolved.outcome === "failed") {
      return resolved;
    }
  }
  const { report, runs, engines } = request.run;
  const counts = report.debtFindingCounts;
  const natives = createNativeDebtSites({
    counts,
    engines,
    unrecorded: report.unrecorded,
    runs,
  });
  const findings = createDebtSites({
    counts,
    engines,
    findings: request.debtFindings,
    runs,
  });
  return {
    outcome: "ok",
    value: debtOutcomesOf({
      sites: inSiteOrder({ sites: [...natives.recordable, ...findings.recordable] }),
      unrecordable: [...findings.unrecordable, ...natives.unrecordable],
      records: request.run.records,
      refused: request.run.report.refused,
      leave: request.run.leave,
    }),
  };
};

export const recordDebt = (request: {
  readonly ports: RecordDebtPorts;
  readonly run: RecordDebtRequest;
}): Commanded<RecordedDebtEffects> => {
  const { ports, run } = request;
  const recounted = createRecountedDebt({
    touched: run.touched,
    debtCounts: run.report.debtCounts,
  });
  const increased = mapTotalsToIncreased(run.totals);
  const debtFindings = listDebtFindings({ report: run.report });
  const hasSites = debtFindings.length > 0 || run.report.unrecorded.length > 0;
  if (!hasSites && run.moved.length === 0 && recounted.length === 0) {
    return { outcome: "ok", value: { outcomes: [], recounted, increased } };
  }
  const held = readHeld(ports);
  if (held.outcome === "failed") {
    return held;
  }
  const outcomes = hasSites ? mapRunToOutcomes({ ports, run, debtFindings }) : NO_OUTCOMES;
  if (outcomes.outcome === "failed") {
    return outcomes;
  }
  const additions = createAdditions({
    outcomes: outcomes.value,
    recordsFolder: ports.recordsFolder,
  });
  if (additions.outcome === "failed") {
    return additions;
  }
  const stored = writeDebtEdits({
    ports,
    held: held.value,
    additions: additions.value,
    repointings: run.moved,
    recounted,
  });
  return stored.outcome === "failed"
    ? stored
    : { outcome: "ok", value: { outcomes: outcomes.value, recounted, increased } };
};

export const pruneDebt = (request: {
  readonly ports: PruneDebtPorts;
  readonly report: Pick<RunReport, "paid" | "stale" | "forfeited" | "debtCounts">;
  readonly touched: TouchedSet;
}): Commanded<Pick<PruneOutcome, "debts" | "records">> => {
  const { ports } = request;
  const { report, touched } = request;
  const stale = mapStaleEntriesToRecords(report);
  const removed = createPrunableDebt({ paid: report.paid, stale, forfeited: report.forfeited });
  const records = mapStaleToPrunableRecords({ stale });
  const recounted = createRecountedDebt({ touched, debtCounts: report.debtCounts });
  const pruned = { debts: { removed, recounted }, records };
  if (removed.length === 0 && recounted.length === 0 && records.length === 0) {
    return { outcome: "ok", value: pruned };
  }
  const held = readHeld(ports);
  if (held.outcome === "failed") {
    return held;
  }
  const checkRecords = mapRecountedToCheckRecords({ recounted });
  const places = [
    ...removed.map(({ place }) => place),
    ...records.map(({ placed }) => placed.place),
    ...checkRecords.places,
  ];
  const edit = createRecordsEdit({
    documents: held.value.documents,
    steps: [
      createRecountStep({ recounted }),
      ...createAddSteps({ additions: checkRecords.additions }),
      createRemoveStep({ places }),
    ],
  });
  const stored = writeEdit({ store: ports.store, held: held.value, edit });
  return stored.outcome === "failed" ? stored : { outcome: "ok", value: pruned };
};

const addLocation = (
  command: Documented & { readonly request: AuthoriseRequest },
): Commanded<AuthoriseOutcome> => {
  const { ports } = command;
  const authorising = createAuthorising({
    recordsFolder: ports.recordsFolder,
    records: command.held,
    request: command.request,
    documents: command.held.documents,
    content: ports.content,
  });
  if (authorising.outcome === "failed") {
    return authorising;
  }
  const outcome: AuthoriseOutcome = { intent: "add", authorising: authorising.value };
  if (authorising.value.judged !== "accepted") {
    return { outcome: "ok", value: outcome };
  }
  const stored = writeEdit({
    store: ports.store,
    held: command.held,
    edit: authorising.value.edit,
  });
  return stored.outcome === "failed" ? stored : { outcome: "ok", value: outcome };
};

const repointLocation = (
  command: Documented & { readonly request: AuthoriseRequest },
): Commanded<AuthoriseOutcome> => {
  const { ports } = command;
  const repointing = createEvidenceRepointing({
    recordsFolder: ports.recordsFolder,
    records: command.held,
    request: command.request,
    documents: command.held.documents,
    content: ports.content,
  });
  if (repointing.outcome === "failed") {
    return repointing;
  }
  const outcome: AuthoriseOutcome = { intent: "repoint", repointing: repointing.value };
  if (repointing.value.judged !== "repointed") {
    return { outcome: "ok", value: outcome };
  }
  const stored = writeEdit({ store: ports.store, held: command.held, edit: repointing.value.edit });
  return stored.outcome === "failed" ? stored : { outcome: "ok", value: outcome };
};

export const authorise = (command: {
  readonly ports: AuthorisePorts;
  readonly intent: AuthoriseIntent;
  readonly request: AuthoriseRequest;
}): Commanded<AuthoriseOutcome> => {
  const held = readHeld(command.ports);
  if (held.outcome === "failed") {
    return held;
  }
  const documented = { ...command, held: held.value };
  switch (command.intent) {
    case "add":
      return addLocation(documented);
    case "repoint":
      return repointLocation(documented);
  }
};

import type {
  AttributedCheckException,
  CheckFinding,
  NamedGovernedRun,
} from "../../domain/finding/governance.ts";
import type { CheckEngines } from "../../domain/language-layer/rule-content.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { StaleRecord } from "../../domain/records/answering/answering.ts";
import type { CheckTotal } from "../../domain/records/answering/check-totals.ts";
import { type DebtOutcome, debtOutcomesOf } from "../../domain/records/debt/debt-effects.ts";
import { debtSitesOf, inSiteOrder } from "../../domain/records/debt/debt-sites.ts";
import { nativeDebtSitesOf } from "../../domain/records/debt/native-debt-sites.ts";
import { type PrunableDebt, prunableDebtOf } from "../../domain/records/debt/prunable-debt.ts";
import { mapReportToPrunableRecords } from "../../domain/records/debt/prunable-records.ts";
import type { PruneOutcome } from "../../domain/records/debt/prune-outcome.ts";
import {
  createRecountedDebt,
  type RecountedDebt,
} from "../../domain/records/debt/recounted-debt.ts";
import type { HoneRecordsFailure } from "../../domain/records/hone-records-failure.ts";
import type {
  RecordsAtBase,
  RecordsDocument,
  RecordsReading,
} from "../../domain/records/hone-records/hone-record.ts";
import type {
  RecordAddition,
  RecordRepointing,
  RecordsEdit,
} from "../../domain/records/hone-records/records-edit.ts";
import { namedRecordsFileOf } from "../../domain/records/hone-records/records-layout.ts";
import { symptomNameOf } from "../../domain/records/record-address.ts";
import type { RunReport } from "../../domain/report/run-report.ts";
import type { BaseRevisionAvailability } from "../../domain/repository/base-revision-availability.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { Result } from "../../domain/result.ts";
import type { AuthoriseIntent, AuthoriseOutcome, AuthoriseRequest } from "../ports/authorising.ts";
import type { RecordsEditor } from "../ports/records/records-editor.ts";
import type { RecordsReader } from "../ports/records/records-reader.ts";
import type { RecordsSource } from "../ports/records/records-source.ts";
import type { RecordsStore, RecordsUnwritable } from "../ports/records/records-store.ts";
import { type AuthorisingPorts, authorisingOf } from "./authorising.ts";
import { createEvidenceRepointing, type EvidenceRepointingPorts } from "./evidence-repointing.ts";

export type RecordCommandFailure =
  | HoneRecordsFailure
  | RecordsUnwritable
  | { readonly kind: "git-failed"; readonly detail: string };

export type RecordDebtPorts = {
  readonly catalogue: SymptomCatalogue;
  readonly engines: CheckEngines;
  readonly source: Pick<RecordsSource, "read">;
  readonly store: RecordsStore;
  readonly recordsReader: Pick<RecordsReader, "recordsReadingOf">;
  readonly recordsEditor: Pick<RecordsEditor, "documentsWithAdded" | "documentsWithRepointed">;
};

export type RecordDebtRequest = {
  readonly findings: readonly CheckFinding[];
  readonly unrecorded: readonly AttributedCheckException[];
  readonly runs: readonly NamedGovernedRun[];
  readonly touched: TouchedSet;
  readonly changed: ReadonlySet<RepoPath>;
  readonly totals: readonly CheckTotal[];
  readonly moved: readonly RecordRepointing[];
  readonly leave: readonly RepoPath[];
};

export type PruneDebtPorts = {
  readonly source: Pick<RecordsSource, "read">;
  readonly store: RecordsStore;
  readonly recordsEditor: Pick<RecordsEditor, "documentsWithRecounted" | "documentsWithRemoved">;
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

const UNMEASURED_BASE: RecordsAtBase = { measured: "no", base: { state: "not-given" } };

const documentsOf = (request: {
  readonly source: Pick<RecordsSource, "read">;
}): Commanded<readonly RecordsDocument[]> => {
  const read = request.source.read();
  return read.outcome === "failed"
    ? { outcome: "failed", error: { kind: "records-folder", failure: read.error } }
    : read;
};

const unmeasuredFailure = (request: {
  readonly base: BaseRevisionAvailability;
}): Commanded<never> => ({
  outcome: "failed",
  error: {
    kind: "git-failed",
    detail:
      request.base.state === "git-failed" ? request.base.gitMessage : "no base revision was given",
  },
});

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

const additionOf = (request: {
  readonly outcome: Extract<DebtOutcome, { readonly effect: "recorded" }>;
}): Commanded<readonly RecordAddition[]> => {
  const { ruleSet } = request.outcome;
  const file = namedRecordsFileOf({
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
            },
          },
        ],
      };
};

const additionsOf = (request: {
  readonly outcomes: readonly DebtOutcome[];
}): Commanded<readonly RecordAddition[]> => {
  const additions = request.outcomes.flatMap((outcome) =>
    outcome.effect === "recorded" ? [additionOf({ outcome })] : [],
  );
  const failed = additions.find((addition) => addition.outcome === "failed");
  return (
    failed ?? {
      outcome: "ok",
      value: additions.flatMap((addition) => (addition.outcome === "ok" ? addition.value : [])),
    }
  );
};

const storedEdits = (request: {
  readonly ports: Pick<RecordDebtPorts, "store" | "recordsEditor">;
  readonly documents: readonly RecordsDocument[];
  readonly additions: readonly RecordAddition[];
  readonly repointings: readonly RecordRepointing[];
}): Commanded<void> => {
  if (request.additions.length === 0 && request.repointings.length === 0) {
    return { outcome: "ok", value: undefined };
  }
  const repointed = request.ports.recordsEditor.documentsWithRepointed({
    documents: request.documents,
    repointings: request.repointings,
  });
  if (repointed.outcome === "failed") {
    return repointed;
  }
  const current = request.documents.map(
    (document) => repointed.value.find(({ file }) => file === document.file) ?? document,
  );
  const added = request.ports.recordsEditor.documentsWithAdded({
    documents: current,
    additions: request.additions,
  });
  if (added.outcome === "failed") {
    return added;
  }
  const write = [
    ...repointed.value.filter(
      ({ file }) => !added.value.some((document) => document.file === file),
    ),
    ...added.value,
  ];
  return request.ports.store.apply({ edit: { write, remove: [] } });
};

const outcomesOf = (request: {
  readonly ports: RecordDebtPorts;
  readonly run: RecordDebtRequest;
  readonly documents: readonly RecordsDocument[];
}): Commanded<readonly DebtOutcome[]> => {
  const held = heldDebtOf(request);
  if (held.outcome === "failed") {
    return held;
  }
  const { touched } = request.run;
  if (touched.measured === "no") {
    return unmeasuredFailure({ base: touched.base });
  }
  const { engines } = request.ports;
  const natives = nativeDebtSitesOf({
    engines,
    unrecorded: request.run.unrecorded,
    runs: request.run.runs,
  });
  const findings = debtSitesOf({
    engines,
    findings: request.run.findings,
    runs: request.run.runs,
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

export const recordDebtOf = (request: {
  readonly ports: RecordDebtPorts;
  readonly run: RecordDebtRequest;
}): Commanded<readonly DebtOutcome[]> => {
  const { ports, run } = request;
  if (run.findings.length === 0 && run.unrecorded.length === 0 && run.moved.length === 0) {
    return { outcome: "ok", value: [] };
  }
  const documents = documentsOf(ports);
  if (documents.outcome === "failed") {
    return documents;
  }
  const outcomes = outcomesOf({ ports, run, documents: documents.value });
  if (outcomes.outcome === "failed") {
    return outcomes;
  }
  const additions = additionsOf({ outcomes: outcomes.value });
  if (additions.outcome === "failed") {
    return additions;
  }
  const stored = storedEdits({
    ports,
    documents: documents.value,
    additions: additions.value,
    repointings: run.moved,
  });
  return stored.outcome === "failed" ? stored : outcomes;
};

const createRecountedEdit = (request: {
  readonly ports: Pick<PruneDebtPorts, "recordsEditor">;
  readonly documents: readonly RecordsDocument[];
  readonly removed: readonly PrunableDebt[];
  readonly records: readonly StaleRecord[];
  readonly recounted: readonly RecountedDebt[];
}): Commanded<RecordsEdit> => {
  const recountedDocuments = request.ports.recordsEditor.documentsWithRecounted({
    documents: request.documents,
    recounts: request.recounted.map(({ place, findings }) => ({ place, findings })),
  });
  if (recountedDocuments.outcome === "failed") {
    return recountedDocuments;
  }
  const current = request.documents.map(
    (document) => recountedDocuments.value.find(({ file }) => file === document.file) ?? document,
  );
  const removal = request.ports.recordsEditor.documentsWithRemoved({
    documents: current,
    places: [
      ...request.removed.map((pruned) => pruned.place),
      ...request.records.map((stale) => stale.placed.place),
    ],
  });
  if (removal.outcome === "failed") {
    return removal;
  }
  const settled = new Set([
    ...removal.value.write.map(({ file }) => file),
    ...removal.value.remove,
  ]);
  return {
    outcome: "ok",
    value: {
      write: [
        ...recountedDocuments.value.filter(({ file }) => !settled.has(file)),
        ...removal.value.write,
      ],
      remove: removal.value.remove,
    },
  };
};

export const pruneDebtOf = (request: {
  readonly ports: PruneDebtPorts;
  readonly report: Pick<RunReport, "paid" | "stale" | "forfeited" | "answered" | "held">;
  readonly touched: TouchedSet;
}): Commanded<Pick<PruneOutcome, "debts" | "records">> => {
  const { ports } = request;
  const removed = prunableDebtOf(request);
  const records = mapReportToPrunableRecords(request);
  const recounted = createRecountedDebt({
    answered: request.report.answered,
    held: request.report.held,
    touched: request.touched,
  });
  const pruned = { debts: { removed, recounted }, records };
  if (removed.length === 0 && recounted.length === 0 && records.length === 0) {
    return { outcome: "ok", value: pruned };
  }
  const documents = documentsOf(ports);
  if (documents.outcome === "failed") {
    return documents;
  }
  const edit = createRecountedEdit({
    ports,
    documents: documents.value,
    removed,
    records,
    recounted,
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

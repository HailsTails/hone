import { z } from "zod";

import type {
  RecordsEditFailure,
  RecordsEditor,
} from "../../../application/ports/records/records-editor.ts";
import { gatheredOutcomes, listedOutcome } from "../../../domain/gathered-outcomes.ts";
import type {
  RecordPlace,
  RecordsDocument,
  WrittenCount,
} from "../../../domain/records/hone-records/hone-record.ts";
import {
  createRecordsDocument,
  type EvidenceReplacement,
  type NewRecord,
  type RecordAddition,
  type RecordRecount,
  type RecordRepointing,
  type RecordsEdit,
} from "../../../domain/records/hone-records/records-edit.ts";
import type { FieldRefused } from "../../../domain/report/field-refused.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import { readEntries } from "../reading/records-entries.ts";

type Edited = Result<readonly RecordsDocument[], RecordsEditFailure>;

const entriesHeldBy = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly file: RepoPath;
}): Result<readonly ReadonlyJsonValue[], RecordsEditFailure> => {
  const held = request.documents.find((document) => document.file === request.file);
  if (held === undefined) {
    return { outcome: "ok", value: [] };
  }
  const entries = readEntries({ document: held });
  return entries.outcome === "ok"
    ? entries
    : { outcome: "failed", error: { kind: "records-documents", refusals: [entries.error] } };
};

const mapNewRecordToEntry = (record: NewRecord): ReadonlyJsonValue => {
  switch (record.kind) {
    case "debt":
      return {
        answers: record.answers,
        file: record.file,
        findings: record.findings,
        ...(record.note === undefined ? {} : { note: record.note }),
      };
    case "authorised-location": {
      const { whys, rootCause, rootEvidence, readback, owner } = record.whyChain;
      return {
        answers: record.answers,
        file: record.file,
        ...(record.outsideParty === undefined ? {} : { outsideParty: record.outsideParty }),
        ...(record.targetType === undefined ? {} : { targetType: record.targetType }),
        ...(record.flaggedNames === undefined ? {} : { flaggedNames: record.flaggedNames }),
        ...(record.pattern === undefined ? {} : { pattern: record.pattern }),
        case: record.case,
        owes: record.owes,
        whyChain: {
          whys: whys.map(({ why, because, evidence }) => ({ why, because, evidence })),
          rootCause,
          rootEvidence,
          readback,
          owner,
        },
      };
    }
  }
};

const filesInOrderOf = (request: {
  readonly additions: readonly RecordAddition[];
}): readonly RepoPath[] => [...new Set(request.additions.map((addition) => addition.file))];

export const documentsWithAdded = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly additions: readonly RecordAddition[];
}): Edited =>
  filesInOrderOf(request).reduce<Edited>(
    (sofar, file) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      const held = entriesHeldBy({ documents: request.documents, file });
      if (held.outcome === "failed") {
        return held;
      }
      const added = request.additions
        .filter((addition) => addition.file === file)
        .map((addition) => mapNewRecordToEntry(addition.record));
      return {
        outcome: "ok",
        value: [
          ...sofar.value,
          createRecordsDocument({ file, records: [...held.value, ...added] }),
        ],
      };
    },
    { outcome: "ok", value: [] },
  );

export const placeOfAddition = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly addition: RecordAddition;
}): RecordPlace => {
  const held = entriesHeldBy({ documents: request.documents, file: request.addition.file });
  return { file: request.addition.file, index: held.outcome === "ok" ? held.value.length : 0 };
};

const entryFieldsSchema = z.record(z.string(), z.json());

const evidencedEntrySchema = entryFieldsSchema.and(
  z.object({ whyChain: z.object({ whys: z.array(entryFieldsSchema) }).catchall(z.json()) }),
);

type RecordChange = {
  readonly place: RecordPlace;
  readonly changeEntry: (
    entry: ReadonlyJsonValue,
  ) => Result<ReadonlyJsonValue, readonly FieldRefused[]>;
};

const createFieldsChange = (request: {
  readonly place: RecordPlace;
  readonly fields: { readonly file: RepoPath } | WrittenCount;
}): RecordChange => ({
  place: request.place,
  changeEntry: (entry) => {
    const read = readDocumentFields({ schema: entryFieldsSchema, document: entry });
    if (read.outcome === "failed") {
      return read;
    }
    const { held: _held, ...kept } = read.value;
    return { outcome: "ok", value: { ...kept, ...request.fields } };
  },
});

const createEvidenceChange = (request: EvidenceReplacement): RecordChange => ({
  place: request.place,
  changeEntry: (entry) => {
    const read = readDocumentFields({ schema: evidencedEntrySchema, document: entry });
    if (read.outcome === "failed") {
      return read;
    }
    const { whyChain } = read.value;
    const evidence = request.evidence.whys.map((why) => ({ evidence: why.evidence }));
    return {
      outcome: "ok",
      value: {
        ...read.value,
        whyChain: {
          ...whyChain,
          whys: whyChain.whys.map((why, position) => ({
            ...why,
            ...evidence[position],
          })),
          rootEvidence: request.evidence.rootEvidence,
        },
      },
    };
  },
});

const mapEntryToChanged = (request: {
  readonly entry: ReadonlyJsonValue;
  readonly file: RepoPath;
  readonly index: number;
  readonly change: RecordChange | undefined;
}): Result<ReadonlyJsonValue, RecordsEditFailure> => {
  const { change } = request;
  if (change === undefined) return { outcome: "ok", value: request.entry };
  const changed = change.changeEntry(request.entry);
  if (changed.outcome === "ok") {
    return changed;
  }
  const refused = changed.error.map((field) => ({
    ...field,
    path: ["records", request.index, ...field.path],
  }));
  return {
    outcome: "failed",
    error: {
      kind: "records-documents",
      refusals: [{ kind: "document-refused", file: request.file, fields: refused }],
    },
  };
};

const mapDocumentsToChanged = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly changes: readonly RecordChange[];
}): Edited =>
  [...new Set(request.changes.map(({ place }) => place.file))].reduce<Edited>(
    (sofar, file) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      const held = entriesHeldBy({ documents: request.documents, file });
      if (held.outcome === "failed") {
        return held;
      }
      const changedAt = new Map(
        request.changes
          .filter(({ place }) => place.file === file)
          .map((change) => [change.place.index, change]),
      );
      const records = gatheredOutcomes({
        outcomes: held.value.map((entry, index) =>
          listedOutcome({
            outcome: mapEntryToChanged({ entry, file, index, change: changedAt.get(index) }),
          }),
        ),
      });
      return records.outcome === "failed"
        ? records
        : {
            outcome: "ok",
            value: [...sofar.value, createRecordsDocument({ file, records: records.value })],
          };
    },
    { outcome: "ok", value: [] },
  );

export const mapRepointingsToDocuments = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly repointings: readonly RecordRepointing[];
}): Edited =>
  mapDocumentsToChanged({
    documents: request.documents,
    changes: request.repointings.map(({ place, file }) =>
      createFieldsChange({ place, fields: { file } }),
    ),
  });

export const mapRecountsToDocuments = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly recounts: readonly RecordRecount[];
}): Edited =>
  mapDocumentsToChanged({
    documents: request.documents,
    changes: request.recounts.map(({ place, ...fields }) => createFieldsChange({ place, fields })),
  });

const placesIn = (request: {
  readonly places: readonly RecordPlace[];
  readonly file: RepoPath;
}): ReadonlySet<number> =>
  new Set(
    request.places.filter((place) => place.file === request.file).map((place) => place.index),
  );

const withoutPlaces = (request: {
  readonly document: RecordsDocument;
  readonly places: readonly RecordPlace[];
}): Result<RecordsEdit, RecordsEditFailure> => {
  const { file } = request.document;
  const removed = placesIn({ places: request.places, file });
  if (removed.size === 0) {
    return { outcome: "ok", value: { write: [], remove: [] } };
  }
  const held = entriesHeldBy({ documents: [request.document], file });
  if (held.outcome === "failed") {
    return held;
  }
  const kept = held.value.filter((_entry, index) => !removed.has(index));
  return {
    outcome: "ok",
    value:
      kept.length === 0
        ? { write: [], remove: [file] }
        : { write: [createRecordsDocument({ file, records: kept })], remove: [] },
  };
};

export const documentsWithRemoved = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly places: readonly RecordPlace[];
}): Result<RecordsEdit, RecordsEditFailure> =>
  request.documents.reduce<Result<RecordsEdit, RecordsEditFailure>>(
    (sofar, document) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      const edit = withoutPlaces({ document, places: request.places });
      return edit.outcome === "failed"
        ? edit
        : {
            outcome: "ok",
            value: {
              write: [...sofar.value.write, ...edit.value.write],
              remove: [...sofar.value.remove, ...edit.value.remove],
            },
          };
    },
    { outcome: "ok", value: { write: [], remove: [] } },
  );

export const replaceEvidence = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly replacement: EvidenceReplacement;
}): Edited =>
  mapDocumentsToChanged({
    documents: request.documents,
    changes: [createEvidenceChange(request.replacement)],
  });

export const recordsEditor: RecordsEditor = {
  documentsWithAdded,
  placeOfAddition,
  mapRepointingsToDocuments,
  mapRecountsToDocuments,
  documentsWithRemoved,
  replaceEvidence,
};

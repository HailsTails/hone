import { z } from "zod";

import type { RecordsReader } from "../../../application/ports/records/records-reader.ts";
import type { HeldRecords } from "../../../application/ports/records/records-source.ts";
import type { WrittenRecordsDocument } from "../../../application/ports/records/written-records.ts";
import { gatheredOutcomes, listedOutcome } from "../../../domain/gathered-outcomes.ts";
import type {
  RecordPlace,
  RecordsDocumentRefusal,
} from "../../../domain/records/hone-records/hone-record.ts";
import {
  type NewRecord,
  type ReadRecordEntry,
  type RecordsDocument,
  type RecordsEntry,
} from "../../../domain/records/hone-records/records-edit.ts";
import type { FieldRefused } from "../../../domain/report/field-refused.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import { readEntries } from "../reading/records-entries.ts";
import { createRecordsDocument } from "./records-text.ts";

type Refused = readonly RecordsDocumentRefusal[];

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

const entryFieldsSchema = z.record(z.string(), z.json());

const evidencedEntrySchema = entryFieldsSchema.and(
  z.object({ whyChain: z.object({ whys: z.array(entryFieldsSchema) }).catchall(z.json()) }),
);

const mapFieldsToRefused = (request: {
  readonly file: RepoPath;
  readonly index: number;
  readonly fields: readonly FieldRefused[];
}): Result<ReadonlyJsonValue, Refused> => ({
  outcome: "failed",
  error: [
    {
      kind: "document-refused",
      file: request.file,
      fields: request.fields.map((field) => ({
        ...field,
        path: ["records", request.index, ...field.path],
      })),
    },
  ],
});

const mapEntryToCounted = (request: {
  readonly raw: ReadonlyJsonValue;
  readonly entry: ReadRecordEntry;
}): Result<ReadonlyJsonValue, readonly FieldRefused[]> => {
  const { file, findings } = request.entry;
  if (file === undefined && findings === undefined) {
    return { outcome: "ok", value: request.raw };
  }
  const read = readDocumentFields({ schema: entryFieldsSchema, document: request.raw });
  if (read.outcome === "failed") {
    return read;
  }
  const { held: _held, ...kept } = read.value;
  return {
    outcome: "ok",
    value: {
      ...kept,
      ...(file === undefined ? {} : { file }),
      ...(findings === undefined ? {} : { findings }),
    },
  };
};

const mapEntryToEvidenced = (request: {
  readonly raw: ReadonlyJsonValue;
  readonly entry: ReadRecordEntry;
}): Result<ReadonlyJsonValue, readonly FieldRefused[]> => {
  const { evidence } = request.entry;
  if (evidence === undefined) {
    return { outcome: "ok", value: request.raw };
  }
  const read = readDocumentFields({ schema: evidencedEntrySchema, document: request.raw });
  if (read.outcome === "failed") {
    return read;
  }
  const { whyChain } = read.value;
  const replaced = evidence.whys.map((why) => ({ evidence: why.evidence }));
  return {
    outcome: "ok",
    value: {
      ...read.value,
      whyChain: {
        ...whyChain,
        whys: whyChain.whys.map((why, position) => ({
          ...why,
          ...replaced[position],
        })),
        rootEvidence: evidence.rootEvidence,
      },
    },
  };
};

const mapReadEntryToWritten = (request: {
  readonly file: RepoPath;
  readonly held: readonly ReadonlyJsonValue[];
  readonly entry: ReadRecordEntry;
}): Result<ReadonlyJsonValue, Refused> => {
  const { place } = request.entry;
  const raw = place.file === request.file ? request.held[place.index] : undefined;
  if (raw === undefined) {
    return {
      outcome: "failed",
      error: [{ kind: "place-unread", file: place.file, index: place.index }],
    };
  }
  const counted = mapEntryToCounted({ raw, entry: request.entry });
  if (counted.outcome === "failed") {
    return mapFieldsToRefused({ file: request.file, index: place.index, fields: counted.error });
  }
  const evidenced = mapEntryToEvidenced({ raw: counted.value, entry: request.entry });
  return evidenced.outcome === "failed"
    ? mapFieldsToRefused({ file: request.file, index: place.index, fields: evidenced.error })
    : evidenced;
};

const mapEntryToWritten = (request: {
  readonly file: RepoPath;
  readonly held: readonly ReadonlyJsonValue[];
  readonly entry: RecordsEntry;
}): Result<ReadonlyJsonValue, Refused> => {
  const { entry } = request;
  switch (entry.kind) {
    case "added":
      return { outcome: "ok", value: mapNewRecordToEntry(entry.record) };
    case "read":
      return mapReadEntryToWritten({ ...request, entry });
  }
};

const mapDocumentToUnchanged = (request: {
  readonly document: RecordsDocument;
  readonly held: readonly ReadonlyJsonValue[];
  readonly heldDocument: WrittenRecordsDocument;
}): WrittenRecordsDocument | undefined =>
  request.document.entries.length === request.held.length &&
  request.document.entries.every(
    (entry, position) =>
      entry.kind === "read" &&
      entry.place.file === request.document.file &&
      entry.place.index === position &&
      entry.file === undefined &&
      entry.findings === undefined &&
      entry.evidence === undefined,
  )
    ? request.heldDocument
    : undefined;

const mapHeldToEntries = (request: {
  readonly held: WrittenRecordsDocument | undefined;
}): Result<readonly ReadonlyJsonValue[], Refused> => {
  if (request.held === undefined) {
    return { outcome: "ok", value: [] };
  }
  const entries = readEntries({ document: request.held });
  return entries.outcome === "ok" ? entries : { outcome: "failed", error: [entries.error] };
};

type Unreadable = "passed-through" | "refused";

const mapDocumentToWritten = (request: {
  readonly held: readonly WrittenRecordsDocument[];
  readonly document: RecordsDocument;
  readonly unreadable: Unreadable;
}): Result<WrittenRecordsDocument, Refused> => {
  const { file } = request.document;
  const heldDocument = request.held.find((held) => held.file === file);
  const entries = mapHeldToEntries({ held: heldDocument });
  if (entries.outcome === "failed") {
    return heldDocument !== undefined &&
      request.unreadable === "passed-through" &&
      request.document.entries.length === 0
      ? { outcome: "ok", value: heldDocument }
      : entries;
  }
  const unchanged =
    heldDocument === undefined
      ? undefined
      : mapDocumentToUnchanged({ document: request.document, held: entries.value, heldDocument });
  if (unchanged !== undefined) {
    return { outcome: "ok", value: unchanged };
  }
  const records = gatheredOutcomes({
    outcomes: request.document.entries.map((entry) =>
      listedOutcome({ outcome: mapEntryToWritten({ file, held: entries.value, entry }) }),
    ),
  });
  return records.outcome === "failed"
    ? records
    : { outcome: "ok", value: createRecordsDocument({ file, records: records.value }) };
};

const mapDocumentsToWritten = (request: {
  readonly held: readonly WrittenRecordsDocument[];
  readonly documents: readonly RecordsDocument[];
  readonly unreadable: Unreadable;
}): Result<readonly WrittenRecordsDocument[], Refused> =>
  gatheredOutcomes({
    outcomes: request.documents.map((document) =>
      listedOutcome({ outcome: mapDocumentToWritten({ ...request, document }) }),
    ),
  });

const mapRemovedToRefusals = (request: {
  readonly held: readonly WrittenRecordsDocument[];
  readonly removed: readonly RecordPlace[];
}): Refused =>
  [...new Set(request.removed.map(({ file }) => file))].flatMap((file) => {
    const entries = mapHeldToEntries({ held: request.held.find((held) => held.file === file) });
    if (entries.outcome === "failed") {
      return entries.error;
    }
    return request.removed
      .filter((place) => place.file === file && entries.value[place.index] === undefined)
      .map(({ index }) => ({ kind: "place-unread", file, index }));
  });

const mapHeldToDocument = (request: { readonly held: WrittenRecordsDocument }): RecordsDocument => {
  const { file } = request.held;
  const entries = readEntries({ document: request.held });
  return {
    file,
    entries:
      entries.outcome === "failed"
        ? []
        : entries.value.map((_entry, index) => ({ kind: "read", place: { file, index } })),
  };
};

export const createHeldRecords = (request: {
  readonly held: readonly WrittenRecordsDocument[];
  readonly recordsReader: RecordsReader;
}): HeldRecords => ({
  documents: request.held.map((held) => mapHeldToDocument({ held })),
  mapDocumentsToReading: ({ documents, content, base }) => {
    const written = mapDocumentsToWritten({
      held: request.held,
      documents,
      unreadable: "passed-through",
    });
    return written.outcome === "failed"
      ? written
      : request.recordsReader.recordsReadingOf({ documents: written.value, content, base });
  },
  mapEditToWritten: ({ edit }) => {
    const written = mapDocumentsToWritten({
      held: request.held,
      documents: edit.write,
      unreadable: "refused",
    });
    const refusals = [
      ...mapRemovedToRefusals({ held: request.held, removed: edit.removed }),
      ...(written.outcome === "failed" ? written.error : []),
    ];
    return written.outcome === "failed" || refusals.length > 0
      ? { outcome: "failed", error: { kind: "records-documents", refusals } }
      : { outcome: "ok", value: { write: written.value, remove: edit.remove } };
  },
});

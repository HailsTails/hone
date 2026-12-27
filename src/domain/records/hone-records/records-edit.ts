import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { ReadonlyJsonValue } from "../../settings/json-values/json-value.ts";
import type { Why, WhyChain } from "../why-chain.ts";
import type {
  FlaggedNames,
  RecordPlace,
  WrittenRecordsDocument,
  WrittenCount,
} from "./hone-record.ts";
import { RECORDS_VERSION } from "./records-layout.ts";

export type NewDebt = {
  readonly kind: "debt";
  readonly answers: string;
  readonly file: RepoPath;
  readonly findings: number;
  readonly note?: string;
};

export type NewAuthorisedLocation = {
  readonly kind: "authorised-location";
  readonly answers: string;
  readonly file: RepoPath;
  readonly outsideParty?: string;
  readonly targetType?: string;
  readonly flaggedNames?: FlaggedNames;
  readonly pattern?: string;
  readonly case: string;
  readonly owes: string;
  readonly whyChain: Omit<WhyChain, "whys"> & { readonly whys: readonly Why[] };
};

export type NewRecord = NewDebt | NewAuthorisedLocation;

export type RecordAddition = { readonly file: RepoPath; readonly record: NewRecord };

export type RecordRepointing = { readonly place: RecordPlace; readonly file: RepoPath };

export type RecordRecount = WrittenCount & { readonly place: RecordPlace };

export type WrittenEvidence = Pick<WhyChain, "rootEvidence"> & {
  readonly whys: readonly Pick<Why, "evidence">[];
};

export type EvidenceReplacement = {
  readonly place: RecordPlace;
  readonly evidence: WrittenEvidence;
};

export type ReadRecordEntry = {
  readonly kind: "read";
  readonly place: RecordPlace;
  readonly file?: RepoPath;
  readonly findings?: number;
  readonly evidence?: WrittenEvidence;
};

export type AddedRecordEntry = { readonly kind: "added"; readonly record: NewRecord };

export type RecordsEntry = ReadRecordEntry | AddedRecordEntry;

export type RecordsDocument = {
  readonly file: RepoPath;
  readonly entries: readonly RecordsEntry[];
};

export type RecordsEdit = {
  readonly write: readonly RecordsDocument[];
  readonly remove: readonly RepoPath[];
};

export type WrittenRecordsEdit = {
  readonly write: readonly WrittenRecordsDocument[];
  readonly remove: readonly RepoPath[];
};

const JSON_INDENT = 2;

export const createRecordsDocument = (request: {
  readonly file: RepoPath;
  readonly records: readonly ReadonlyJsonValue[];
}): WrittenRecordsDocument => ({
  file: request.file,
  document: { version: RECORDS_VERSION, records: request.records },
});

export const recordsTextOf = (request: { readonly document: unknown }): string =>
  `${JSON.stringify(request.document, null, JSON_INDENT)}\n`;

const mapFileToEntries = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly file: RepoPath;
}): readonly RecordsEntry[] =>
  request.documents.find((document) => document.file === request.file)?.entries ?? [];

const mapEntryToPlaced = <Placed>(request: {
  readonly entry: RecordsEntry;
  readonly placed: readonly Placed[];
  readonly placeOf: (placed: Placed) => RecordPlace;
}): Placed | undefined => {
  const { entry } = request;
  return entry.kind === "read"
    ? request.placed.find((placed) => {
        const place = request.placeOf(placed);
        return place.file === entry.place.file && place.index === entry.place.index;
      })
    : undefined;
};

export const mapAdditionsToDocuments = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly additions: readonly RecordAddition[];
}): readonly RecordsDocument[] =>
  [...new Set(request.additions.map((addition) => addition.file))].map((file) => ({
    file,
    entries: [
      ...mapFileToEntries({ documents: request.documents, file }),
      ...request.additions
        .filter((addition) => addition.file === file)
        .map((addition): RecordsEntry => ({ kind: "added", record: addition.record })),
    ],
  }));

export const mapAdditionToPlace = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly addition: RecordAddition;
}): RecordPlace => ({
  file: request.addition.file,
  index: mapFileToEntries({ documents: request.documents, file: request.addition.file }).length,
});

type EntryChange = {
  readonly place: RecordPlace;
  readonly change: Pick<ReadRecordEntry, "file" | "findings" | "evidence">;
};

const mapChangesToDocuments = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly changes: readonly EntryChange[];
}): readonly RecordsDocument[] =>
  [...new Set(request.changes.map(({ place }) => place.file))].map((file) => ({
    file,
    entries: mapFileToEntries({ documents: request.documents, file }).map((entry) => {
      const found = mapEntryToPlaced({
        entry,
        placed: request.changes,
        placeOf: ({ place }) => place,
      });
      return found === undefined ? entry : { ...entry, ...found.change };
    }),
  }));

export const mapRepointingsToDocuments = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly repointings: readonly RecordRepointing[];
}): readonly RecordsDocument[] =>
  mapChangesToDocuments({
    documents: request.documents,
    changes: request.repointings.map(({ place, file }) => ({ place, change: { file } })),
  });

export const mapRecountsToDocuments = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly recounts: readonly RecordRecount[];
}): readonly RecordsDocument[] =>
  mapChangesToDocuments({
    documents: request.documents,
    changes: request.recounts.map(({ place, findings }) => ({ place, change: { findings } })),
  });

export const mapEvidenceToDocuments = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly replacement: EvidenceReplacement;
}): readonly RecordsDocument[] =>
  mapChangesToDocuments({
    documents: request.documents,
    changes: [
      { place: request.replacement.place, change: { evidence: request.replacement.evidence } },
    ],
  });

export const mapRemovalsToEdit = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly places: readonly RecordPlace[];
}): RecordsEdit => {
  const edited = request.documents.flatMap((document) => {
    const kept = document.entries.filter(
      (entry) =>
        mapEntryToPlaced({ entry, placed: request.places, placeOf: (place) => place }) ===
        undefined,
    );
    return kept.length === document.entries.length ? [] : [{ file: document.file, entries: kept }];
  });
  return {
    write: edited.filter(({ entries }) => entries.length > 0),
    remove: edited.filter(({ entries }) => entries.length === 0).map(({ file }) => file),
  };
};

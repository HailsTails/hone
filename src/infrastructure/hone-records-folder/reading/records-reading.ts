import type { RecordsReader } from "../../../application/ports/records/records-reader.ts";
import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import type {
  Symptom,
  SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { mapAuthorisedLocationToCatalogueNotes } from "../../../domain/records/hone-records/catalogue-notes.ts";
import type {
  BaseMeasurement,
  PlacedRecord,
  RecordPlace,
  RecordNote,
  RecordsAtBase,
  RecordsDocument,
  RecordsDocumentRefusal,
  RecordsReading,
  RefusedRecord,
} from "../../../domain/records/hone-records/hone-record.ts";
import {
  type IdentityPlace,
  mapRecordToIdentityPlace,
  sameRecordIdentity,
} from "../../../domain/records/hone-records/record-identity.ts";
import { mapRecordsFileToStanding } from "../../../domain/records/hone-records/records-layout.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import type { RuleSetName } from "../../../domain/rule-set/identifier-types.ts";
import { createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { recordsDocumentSchema } from "../records-wire.ts";
import { type CarriedBase, createCarriedBase } from "./carried-standing.ts";
import { mapZodIssuesToRecordIssues } from "./record-issues.ts";
import { type FiledUnder, type RecordLookups, createRecord } from "./record-resolution.ts";

type PlacedEntry = {
  readonly place: RecordPlace;
  readonly filedUnder: FiledUnder;
  readonly entry: ReadonlyJsonValue;
};

type Judged =
  | { readonly placed: "record"; readonly record: PlacedRecord }
  | { readonly placed: "refused"; readonly refused: RefusedRecord };

type ReadingLookups = RecordLookups & Pick<SymptomCatalogue, "symptoms">;

const ruleSetsReadOf = (request: {
  readonly symptoms: readonly Symptom[];
}): ReadonlySet<RuleSetName> =>
  new Set(
    request.symptoms.flatMap(({ ruleSet }) => createRuleSetFacts({ ruleSet }).recordsSegments),
  );

const mapDocumentToEntries = (request: {
  readonly recordsFolder: RepoPath;
  readonly document: RecordsDocument;
  readonly ruleSetsRead: ReadonlySet<RuleSetName>;
}): Result<readonly PlacedEntry[], RecordsDocumentRefusal> => {
  const { file } = request.document;
  const standing = mapRecordsFileToStanding({ recordsFolder: request.recordsFolder, file });
  if (standing.standing === "not-a-records-file") {
    return { outcome: "failed", error: { kind: "not-a-records-file", file } };
  }
  const unread =
    standing.standing === "named"
      ? createRuleSetFacts({ ruleSet: standing.ruleSet }).recordsSegments.find(
          (segment) => !request.ruleSetsRead.has(segment),
        )
      : undefined;
  if (unread !== undefined) {
    return { outcome: "failed", error: { kind: "unknown-rule-set", file, ruleSet: unread } };
  }
  const parsed = recordsDocumentSchema.safeParse(request.document.document);
  if (!parsed.success) {
    return {
      outcome: "failed",
      error: {
        kind: "document-refused",
        file,
        issues: mapZodIssuesToRecordIssues({ issues: parsed.error.issues }),
      },
    };
  }
  return {
    outcome: "ok",
    value: parsed.data.records.map((entry, index) => ({
      place: { file, index },
      filedUnder:
        standing.standing === "named"
          ? { kind: standing.kind, ruleSet: standing.ruleSet }
          : { kind: standing.kind },
      entry,
    })),
  };
};

const UNJUDGED_BASE: CarriedBase = { measured: "no" };

const createWrittenRecord = (request: {
  readonly placed: PlacedEntry;
  readonly lookups: ReadingLookups;
}): Pick<RefusedRecord, "written"> => {
  const { place, filedUnder, entry } = request.placed;
  const written = createRecord({
    ...request.lookups,
    base: UNJUDGED_BASE,
    file: place.file,
    entry,
    filedUnder,
  });
  return written.outcome === "ok" ? { written: written.value } : {};
};

const createJudgedEntry = (request: {
  readonly placed: PlacedEntry;
  readonly lookups: ReadingLookups;
  readonly carriedBase: CarriedBase;
}): Judged => {
  const { place, filedUnder, entry } = request.placed;
  const record = createRecord({
    ...request.lookups,
    base: request.carriedBase,
    file: place.file,
    entry,
    filedUnder,
  });
  return record.outcome === "failed"
    ? {
        placed: "refused",
        refused: {
          place,
          refusals: record.error,
          ...createWrittenRecord(request),
        },
      }
    : { placed: "record", record: { place, record: record.value } };
};

const duplicateJudged = (request: {
  readonly judged: Judged;
  readonly earlier: readonly Judged[];
}): Judged => {
  const { judged } = request;
  if (judged.placed === "refused") {
    return judged;
  }
  const first = request.earlier.find(
    (candidate) =>
      candidate.placed === "record" &&
      sameRecordIdentity({ left: candidate.record.record, right: judged.record.record }) === "same",
  );
  return first === undefined || first.placed === "refused"
    ? judged
    : {
        placed: "refused",
        refused: {
          place: judged.record.place,
          refusals: [{ kind: "duplicate", of: first.record.place }],
        },
      };
};

type Positioned = { readonly judged: Judged; readonly position: number };

const recordsByIdentityPlace = (request: {
  readonly judged: readonly Judged[];
}): ReadonlyMap<IdentityPlace, readonly Positioned[]> =>
  Map.groupBy(
    request.judged.flatMap((judged, position) =>
      judged.placed === "record"
        ? [{ judged, position, place: mapRecordToIdentityPlace({ record: judged.record.record }) }]
        : [],
    ),
    ({ place }) => place,
  );

const earlierAtPlace = (request: {
  readonly byPlace: ReadonlyMap<IdentityPlace, readonly Positioned[]>;
  readonly judged: Judged;
  readonly position: number;
}): readonly Judged[] =>
  request.judged.placed === "refused"
    ? []
    : (
        request.byPlace.get(mapRecordToIdentityPlace({ record: request.judged.record.record })) ??
        []
      )
        .filter(({ position }) => position < request.position)
        .map(({ judged }) => judged);

const withoutDuplicates = (request: { readonly judged: readonly Judged[] }): readonly Judged[] => {
  const byPlace = recordsByIdentityPlace(request);
  return request.judged.map((judged, position) =>
    duplicateJudged({ judged, earlier: earlierAtPlace({ byPlace, judged, position }) }),
  );
};

const createBaseMeasurement = (request: {
  readonly base: RecordsAtBase;
  readonly carriedBase: CarriedBase;
  readonly lookups: ReadingLookups;
}): BaseMeasurement => {
  const { base, carriedBase, lookups } = request;
  if (base.measured === "no") return { measured: "no", base: base.base };
  const ruleSetsRead = ruleSetsReadOf(lookups);
  const listed = base.documents.map((document) =>
    mapDocumentToEntries({ recordsFolder: lookups.recordsFolder, document, ruleSetsRead }),
  );
  const judged = listed.flatMap((entries) =>
    entries.outcome === "ok"
      ? entries.value.map((placed) => createJudgedEntry({ placed, lookups, carriedBase }))
      : [],
  );
  const incomplete =
    listed.some((entries) => entries.outcome === "failed") ||
    judged.some((entry) => entry.placed === "refused");
  const placements = judged.flatMap((entry) => (entry.placed === "record" ? [entry.record] : []));
  return incomplete ? { measured: "partial", placements } : { measured: "yes", placements };
};

const mapPlacedRecordToNotes = (request: {
  readonly placed: PlacedRecord;
}): readonly RecordNote[] => {
  const { place, record } = request.placed;
  return record.kind === "authorised-location"
    ? mapAuthorisedLocationToCatalogueNotes({ record }).map((note) => ({ place, note }))
    : [];
};

const createRecordsReading = (request: {
  readonly judged: readonly Judged[];
  readonly base: RecordsAtBase;
  readonly carriedBase: CarriedBase;
  readonly lookups: ReadingLookups;
}): RecordsReading => {
  const records = request.judged.flatMap((judged) =>
    judged.placed === "record" ? [judged.record] : [],
  );
  return {
    records,
    refused: request.judged.flatMap((judged) =>
      judged.placed === "refused" ? [judged.refused] : [],
    ),
    notes: records.flatMap((placed) => mapPlacedRecordToNotes({ placed })),
    base: createBaseMeasurement(request),
  };
};

export const readRecords = (
  request: ReadingLookups & {
    readonly documents: readonly RecordsDocument[];
    readonly base: RecordsAtBase;
  },
): Result<RecordsReading, readonly RecordsDocumentRefusal[]> => {
  const { documents, base, ...lookups } = request;
  const ruleSetsRead = ruleSetsReadOf(lookups);
  const entries = documents.map((document) =>
    mapDocumentToEntries({ recordsFolder: lookups.recordsFolder, document, ruleSetsRead }),
  );
  const refusals = entries.flatMap((listed) => (listed.outcome === "failed" ? [listed.error] : []));
  if (refusals.length > 0) {
    return { outcome: "failed", error: refusals };
  }
  const placed = entries.flatMap((listed) => (listed.outcome === "ok" ? listed.value : []));
  const carriedBase = createCarriedBase({ base });
  const judged = placed.map((entry) => createJudgedEntry({ placed: entry, lookups, carriedBase }));
  return {
    outcome: "ok",
    value: createRecordsReading({
      judged: withoutDuplicates({ judged }),
      base,
      carriedBase,
      lookups,
    }),
  };
};

export const createRecordsReader = (request: {
  readonly recordsFolder: RepoPath;
}): RecordsReader => ({
  recordsReadingOf: ({ documents, catalogue, base }) =>
    readRecords({
      recordsFolder: request.recordsFolder,
      documents,
      base,
      content: createRuleContent({ catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue }] }),
      symptoms: catalogue.symptoms,
      cases: catalogue.cases,
      namedBans: catalogue.namedBans,
    }),
});

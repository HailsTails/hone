import type {
  RecordsAtBase,
  WrittenRecordsDocument,
} from "../../../application/ports/records/written-records.ts";
import {
  type FoundAtBase,
  mapBaseToCarriedStanding,
} from "../../../domain/records/hone-records/carried-standing.ts";
import type {
  CarriedStanding,
  RecordRefusal,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import {
  isJsonObject,
  type JsonSameness,
  sameJsonValue,
} from "../../../domain/settings/json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { debtWireSchema, recordsDocumentSchema } from "../records-wire.ts";

export type CarriedBase =
  | { readonly measured: "no" }
  | {
      readonly measured: "yes";
      readonly entriesByFile: ReadonlyMap<RepoPath, readonly ReadonlyJsonValue[]>;
      readonly unmapped: readonly ReadonlyJsonValue[];
    };

const mapDocumentToParsedEntries = (
  document: WrittenRecordsDocument,
): readonly ReadonlyJsonValue[] => {
  const parsed = recordsDocumentSchema.safeParse(document.document);
  return parsed.success ? parsed.data.records : [];
};

export const createCarriedBase = (request: { readonly base: RecordsAtBase }): CarriedBase => {
  const { base } = request;
  if (base.measured === "no") return { measured: "no" };
  const documentsByFile = Map.groupBy(base.documents, (document) => document.file);
  return {
    measured: "yes",
    entriesByFile: new Map(
      [...documentsByFile].map(([file, documents]) => [
        file,
        documents.flatMap(mapDocumentToParsedEntries),
      ]),
    ),
    unmapped: base.unmapped,
  };
};

const mapEntryToCarriedDebtFields = (entry: ReadonlyJsonValue): ReadonlyJsonValue | undefined => {
  if (!isJsonObject(entry)) return undefined;
  const { findings, held, ...carried } = entry;
  const counts = debtWireSchema.pick({ findings: true, held: true }).safeParse({ findings, held });
  return counts.success ? carried : undefined;
};

const mapValuesToSameness = (request: {
  readonly values: readonly ReadonlyJsonValue[];
  readonly value: ReadonlyJsonValue;
}): JsonSameness =>
  request.values.some((each) => sameJsonValue({ left: request.value, right: each }) === "same")
    ? "same"
    : "different";

type CarriedEntry = {
  readonly base: CarriedBase;
  readonly file: RepoPath;
  readonly entry: ReadonlyJsonValue;
  readonly carried: ReadonlyJsonValue;
};

const mapEntryToFoundAtBase = (
  request: CarriedEntry & {
    readonly entriesAtBase: readonly ReadonlyJsonValue[] | undefined;
    readonly unmapped: readonly ReadonlyJsonValue[];
    readonly mapEntry: (entry: ReadonlyJsonValue) => ReadonlyJsonValue | undefined;
  },
): FoundAtBase => {
  if (request.entriesAtBase === undefined) {
    return mapValuesToSameness({ values: request.unmapped, value: request.carried }) === "same"
      ? "unmapped-same"
      : "different";
  }
  const entry = request.mapEntry(request.entry);
  if (entry === undefined) return "different";
  return request.entriesAtBase.some(
    (each) => sameJsonValue({ left: entry, right: request.mapEntry(each) }) === "same",
  )
    ? "same-entry"
    : "different";
};

const readCarriedStanding = (
  request: CarriedEntry & {
    readonly mapEntry: (entry: ReadonlyJsonValue) => ReadonlyJsonValue | undefined;
  },
): Result<CarriedStanding, readonly RecordRefusal[]> => {
  const { base } = request;
  return mapBaseToCarriedStanding(
    base.measured === "no"
      ? base
      : {
          measured: "yes",
          found: mapEntryToFoundAtBase({
            ...request,
            entriesAtBase: base.entriesByFile.get(request.file),
            unmapped: base.unmapped,
          }),
        },
  );
};

export const createCarriedStanding = (request: CarriedEntry) =>
  readCarriedStanding({ ...request, mapEntry: (entry) => entry });

export const createCarriedDebtStanding = (request: CarriedEntry) =>
  readCarriedStanding({ ...request, mapEntry: mapEntryToCarriedDebtFields });

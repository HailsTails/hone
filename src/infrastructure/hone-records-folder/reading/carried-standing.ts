import type {
  CarriedStanding,
  RecordRefusal,
  RecordsAtBase,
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

type MeasuredBase = Extract<RecordsAtBase, { readonly measured: "yes" }>;

type FileAtBase =
  | { readonly presence: "present-in-base"; readonly entries: readonly ReadonlyJsonValue[] }
  | { readonly presence: "absent-from-base" };

const mapBaseToFileAtBase = (request: {
  readonly base: MeasuredBase;
  readonly file: RepoPath;
}): FileAtBase => {
  const documents = request.base.documents.filter((document) => document.file === request.file);
  if (documents.length === 0) {
    return { presence: "absent-from-base" };
  }
  return {
    presence: "present-in-base",
    entries: documents.flatMap((document) => {
      const parsed = recordsDocumentSchema.safeParse(document.document);
      return parsed.success ? parsed.data.records : [];
    }),
  };
};

const mapEntryToCarriedDebtFields = (entry: ReadonlyJsonValue): ReadonlyJsonValue | undefined => {
  if (!isJsonObject(entry)) return undefined;
  if (entry.findings === undefined) return entry;
  if (!debtWireSchema.shape.findings.safeParse(entry.findings).success) return undefined;
  const { findings: _findings, ...carried } = entry;
  return carried;
};

const mapValuesToSameness = (request: {
  readonly values: readonly ReadonlyJsonValue[];
  readonly value: ReadonlyJsonValue;
}): JsonSameness =>
  request.values.some((each) => sameJsonValue({ left: request.value, right: each }) === "same")
    ? "same"
    : "different";

type CarriedEntry = {
  readonly base: RecordsAtBase;
  readonly file: RepoPath;
  readonly entry: ReadonlyJsonValue;
  readonly carried: ReadonlyJsonValue;
};

const readCarriedStanding = (
  request: CarriedEntry & {
    readonly mapEntry: (entry: ReadonlyJsonValue) => ReadonlyJsonValue | undefined;
  },
): Result<CarriedStanding, readonly RecordRefusal[]> => {
  const { base } = request;
  if (base.measured === "no") {
    return { outcome: "ok", value: { judgement: "unjudged", cause: "base-not-measured" } };
  }
  const changed: Result<CarriedStanding, readonly RecordRefusal[]> = {
    outcome: "failed",
    error: [{ kind: "carried-changed-since-base" }],
  };
  const fileAtBase = mapBaseToFileAtBase({ base, file: request.file });
  switch (fileAtBase.presence) {
    case "present-in-base": {
      const entry = request.mapEntry(request.entry);
      if (entry === undefined) return changed;
      const matches = fileAtBase.entries.some(
        (each) => sameJsonValue({ left: entry, right: request.mapEntry(each) }) === "same",
      );
      return matches ? { outcome: "ok", value: { judgement: "established" } } : changed;
    }
    case "absent-from-base":
      return mapValuesToSameness({ values: base.unmapped, value: request.carried }) === "same"
        ? { outcome: "ok", value: { judgement: "unjudged", cause: "base-entry-unmapped" } }
        : changed;
  }
};

export const createCarriedStanding = (request: CarriedEntry) =>
  readCarriedStanding({ ...request, mapEntry: (entry) => entry });

export const createCarriedDebtStanding = (request: CarriedEntry) =>
  readCarriedStanding({ ...request, mapEntry: mapEntryToCarriedDebtFields });

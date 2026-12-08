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

const mapEntryToCarriedDebtFields = (entry: ReadonlyJsonValue): ReadonlyJsonValue => {
  if (
    !isJsonObject(entry) ||
    entry.findings === undefined ||
    !debtWireSchema.shape.findings.safeParse(entry.findings).success
  )
    return entry;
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
  request: CarriedEntry & { readonly kind: "debt" | "authorised-location" },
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
      const { kind } = request;
      const entry = kind === "debt" ? mapEntryToCarriedDebtFields(request.entry) : request.entry;
      const matches = fileAtBase.entries.some(
        (each) =>
          sameJsonValue({
            left: entry,
            right: kind === "debt" ? mapEntryToCarriedDebtFields(each) : each,
          }) === "same",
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
  readCarriedStanding({ ...request, kind: "authorised-location" });

export const createCarriedDebtStanding = (request: CarriedEntry) =>
  readCarriedStanding({ ...request, kind: "debt" });

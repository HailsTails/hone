import type {
  CarriedStanding,
  RecordRefusal,
  RecordsAtBase,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import {
  type JsonSameness,
  sameJsonValue,
} from "../../../domain/settings/json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { recordsDocumentSchema } from "../records-wire.ts";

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

const mapValuesToSameness = (request: {
  readonly values: readonly ReadonlyJsonValue[];
  readonly value: ReadonlyJsonValue;
}): JsonSameness =>
  request.values.some((each) => sameJsonValue({ left: request.value, right: each }) === "same")
    ? "same"
    : "different";

export const createCarriedStanding = (request: {
  readonly base: RecordsAtBase;
  readonly file: RepoPath;
  readonly entry: ReadonlyJsonValue;
  readonly carried: ReadonlyJsonValue;
}): Result<CarriedStanding, readonly RecordRefusal[]> => {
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
    case "present-in-base":
      return mapValuesToSameness({ values: fileAtBase.entries, value: request.entry }) === "same"
        ? { outcome: "ok", value: { judgement: "established" } }
        : changed;
    case "absent-from-base":
      return mapValuesToSameness({ values: base.unmapped, value: request.carried }) === "same"
        ? { outcome: "ok", value: { judgement: "unjudged", cause: "base-entry-unmapped" } }
        : changed;
  }
};

import {
  type CarriedBaseMatch,
  judgeCarriedBase,
} from "../../../domain/records/hone-records/carried-base.ts";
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

type Carrying = {
  readonly base: RecordsAtBase;
  readonly file: RepoPath;
  readonly entry: ReadonlyJsonValue;
  readonly carried: ReadonlyJsonValue;
};

const mapBaseToCarriedMatch = (
  request: Pick<Carrying, "base" | "file" | "carried"> & {
    readonly compareEntry: (entry: ReadonlyJsonValue) => JsonSameness;
  },
): CarriedBaseMatch => {
  const { base } = request;
  if (base.measured === "no") return "not-measured";

  const fileAtBase = mapBaseToFileAtBase({ base, file: request.file });
  switch (fileAtBase.presence) {
    case "present-in-base":
      return fileAtBase.entries.some((entry) => request.compareEntry(entry) === "same")
        ? "same-record"
        : "different-record";
    case "absent-from-base":
      return base.unmapped.some(
        (entry) => sameJsonValue({ left: request.carried, right: entry }) === "same",
      )
        ? "unmapped-entry"
        : "different-record";
  }
};

export const createCarriedStanding = (
  request: Carrying,
): Result<CarriedStanding, readonly RecordRefusal[]> =>
  judgeCarriedBase(
    mapBaseToCarriedMatch({
      ...request,
      compareEntry: (entry) => sameJsonValue({ left: request.entry, right: entry }),
    }),
  );

const mapDebtToCarriedFields = (entry: ReadonlyJsonValue): ReadonlyJsonValue => {
  if (
    !isJsonObject(entry) ||
    entry.findings === undefined ||
    !debtWireSchema.shape.findings.safeParse(entry.findings).success
  )
    return entry;
  const { findings: _findings, ...carriedFields } = entry;
  return carriedFields;
};

export const createCarriedDebtStanding = (
  request: Carrying,
): Result<CarriedStanding, readonly RecordRefusal[]> => {
  const carriedFields = mapDebtToCarriedFields(request.entry);
  return judgeCarriedBase(
    mapBaseToCarriedMatch({
      ...request,
      compareEntry: (entry) =>
        sameJsonValue({ left: carriedFields, right: mapDebtToCarriedFields(entry) }),
    }),
  );
};

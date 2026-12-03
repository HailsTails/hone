import type {
  CarriedStanding,
  RecordRefusal,
  RecordsAtBase,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { sameJsonValue } from "../../../domain/settings/json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { recordsDocumentSchema } from "../records-wire.ts";

type MeasuredBase = Extract<RecordsAtBase, { readonly measured: "yes" }>;

const mapBaseToEntriesInFile = (request: {
  readonly base: MeasuredBase;
  readonly file: RepoPath;
}): readonly ReadonlyJsonValue[] =>
  request.base.documents
    .filter((document) => document.file === request.file)
    .flatMap((document) => {
      const parsed = recordsDocumentSchema.safeParse(document.document);
      return parsed.success ? parsed.data.records : [];
    });

const holdsSame = (request: {
  readonly values: readonly ReadonlyJsonValue[];
  readonly value: ReadonlyJsonValue;
}): boolean =>
  request.values.some((each) => sameJsonValue({ left: request.value, right: each }) === "same");

const claimsUnmappedEntry = (request: {
  readonly base: MeasuredBase;
  readonly file: RepoPath;
  readonly carried: ReadonlyJsonValue;
}): boolean =>
  !request.base.documents.some((document) => document.file === request.file) &&
  holdsSame({ values: request.base.unmapped, value: request.carried });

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
  if (
    holdsSame({
      values: mapBaseToEntriesInFile({ base, file: request.file }),
      value: request.entry,
    })
  ) {
    return { outcome: "ok", value: { judgement: "established" } };
  }
  return claimsUnmappedEntry({ base, file: request.file, carried: request.carried })
    ? { outcome: "ok", value: { judgement: "unjudged", cause: "base-entry-unmapped" } }
    : { outcome: "failed", error: [{ kind: "carried-changed-since-base" }] };
};

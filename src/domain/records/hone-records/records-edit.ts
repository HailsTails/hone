import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { ReadonlyJsonValue } from "../../settings/json-values/json-value.ts";
import type { Why, WhyChain } from "../why-chain.ts";
import type { RecordPlace, RecordsDocument, WrittenCount } from "./hone-record.ts";
import { RECORDS_VERSION } from "./records-layout.ts";

export type RecordAddition = { readonly file: RepoPath; readonly entry: ReadonlyJsonValue };

export type RecordRepointing = { readonly place: RecordPlace; readonly file: RepoPath };

export type RecordRecount = WrittenCount & { readonly place: RecordPlace };

export type WrittenEvidence = Pick<WhyChain, "rootEvidence"> & {
  readonly whys: readonly Pick<Why, "evidence">[];
};

export type EvidenceReplacement = {
  readonly place: RecordPlace;
  readonly evidence: WrittenEvidence;
};

export type RecordsEdit = {
  readonly write: readonly RecordsDocument[];
  readonly remove: readonly RepoPath[];
};

const JSON_INDENT = 2;

export const createRecordsDocument = (request: {
  readonly file: RepoPath;
  readonly records: readonly ReadonlyJsonValue[];
}): RecordsDocument => ({
  file: request.file,
  document: { version: RECORDS_VERSION, records: request.records },
});

export const recordsTextOf = (request: { readonly document: unknown }): string =>
  `${JSON.stringify(request.document, null, JSON_INDENT)}\n`;

import type { RecordsBaseAvailability } from "../../../domain/repository/records-base-availability.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";

export type WrittenRecordsDocument = { readonly file: RepoPath; readonly document: unknown };

export type WrittenRecordsEdit = {
  readonly write: readonly WrittenRecordsDocument[];
  readonly remove: readonly RepoPath[];
};

export type RecordsAtRevision = {
  readonly documents: readonly WrittenRecordsDocument[];
  readonly unmapped: readonly ReadonlyJsonValue[];
};

export type RecordsAtBase =
  | ({ readonly measured: "yes" } & RecordsAtRevision)
  | { readonly measured: "no"; readonly base: RecordsBaseAvailability };

export type CarriedEntry = { readonly [key: string]: ReadonlyJsonValue };

import type { BaseRevisionAvailability } from "./base-revision-availability.ts";
import type { FoundTreeFailure } from "./found-tree-failure.ts";

export type RecordsBaseAvailability =
  | BaseRevisionAvailability
  | { readonly state: "found-tree-unreadable"; readonly failure: FoundTreeFailure };

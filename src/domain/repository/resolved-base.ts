import type { BaseRevisionAvailability } from "./base-revision-availability.ts";
import type { Commit } from "./commit-types.ts";

export type BaseProvenance = "branch-point" | "in-history" | "outside-history";

export type MeasuredBase = {
  readonly measured: "yes";
  readonly changesSince: Commit;
  readonly recordsAt: Commit;
  readonly provenance: BaseProvenance;
};

export type ResolvedBase =
  | MeasuredBase
  | { readonly measured: "no"; readonly base: BaseRevisionAvailability };

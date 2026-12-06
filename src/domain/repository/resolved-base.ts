import type { BaseRevisionAvailability } from "./base-revision-availability.ts";
import type { Commit } from "./commit-types.ts";

export type MeasuredBase = { readonly measured: "yes"; readonly commit: Commit } & (
  | { readonly provenance: "branch-point"; readonly target: string }
  | { readonly provenance: "in-history" }
);

export type ResolvedBase =
  | MeasuredBase
  | { readonly measured: "no"; readonly base: BaseRevisionAvailability };

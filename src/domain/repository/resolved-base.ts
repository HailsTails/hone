import type { BaseRevisionAvailability } from "./base-revision-availability.ts";
import type { Commit } from "./commit-types.ts";

type MeasuredCommits = {
  readonly measured: "yes";
  readonly changesSince: Commit;
  readonly recordsAt: Commit;
};

export type MeasuredBase = MeasuredCommits &
  (
    | { readonly provenance: "branch-point"; readonly target: string }
    | { readonly provenance: "in-history" }
    | { readonly provenance: "outside-history"; readonly revision: string }
  );

export type ResolvedBase =
  | MeasuredBase
  | { readonly measured: "no"; readonly base: BaseRevisionAvailability };

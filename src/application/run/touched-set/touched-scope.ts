import type { Commit } from "../../../domain/repository/commit-types.ts";

export type TouchedMeasuring = "when-debt-held" | "always";

export type LandingVerification =
  | { readonly kind: "verified" }
  | { readonly kind: "outside-history"; readonly revision: Commit }
  | { readonly kind: "unmeasured" };

export type NoNewFindingsScope = {
  readonly forfeiture: "no-new-findings";
  readonly landing: LandingVerification;
};

export type UnpinnedScope =
  | { readonly forfeiture: "this-run"; readonly measuring: TouchedMeasuring }
  | { readonly forfeiture: "elsewhere" };

export type TouchedScope = UnpinnedScope | NoNewFindingsScope;

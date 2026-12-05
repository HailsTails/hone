export type TouchedMeasuring = "when-debt-held" | "always";

export type NoNewFindingsScope = { readonly forfeiture: "no-new-findings" };

export type UnpinnedScope =
  | { readonly forfeiture: "this-run"; readonly measuring: TouchedMeasuring }
  | { readonly forfeiture: "elsewhere" };

export type TouchedScope = UnpinnedScope | NoNewFindingsScope;

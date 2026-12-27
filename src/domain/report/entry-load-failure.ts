import type { LoadFailure } from "../command-line/load-failure.ts";
import type { RunLoadFailure } from "./run-load-failure.ts";

export type EntryLoadFailure =
  | { readonly kind: "load-failed"; readonly failure: LoadFailure }
  | { readonly kind: "run-load-failed"; readonly failure: RunLoadFailure };

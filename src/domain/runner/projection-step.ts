import type { RunLoadFailure } from "../report/run-load-failure.ts";
import type { ProjectionWrite } from "./runner-result-types.ts";

export type ProjectionStep =
  | { readonly step: "not-needed" }
  | { readonly step: "projected"; readonly writes: readonly ProjectionWrite[] }
  | { readonly step: "failed"; readonly failure: RunLoadFailure };

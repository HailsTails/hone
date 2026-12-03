import {
  createRunLoadFailure,
  type RunLoadFailure,
  type RunLoadFailureSource,
  type SharedLoadFailure,
} from "./run-load-failure.ts";

export type NotReadyYetSource = Extract<SharedLoadFailure, { readonly kind: "not-ready-yet" }>;

export type RunFailureSource = RunLoadFailureSource | NotReadyYetSource;

export const createRunFailure = (request: { readonly source: RunFailureSource }): RunLoadFailure =>
  request.source.kind === "not-ready-yet"
    ? { context: "shared", failure: request.source }
    : createRunLoadFailure({ source: request.source });

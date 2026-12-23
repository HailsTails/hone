import type { CommandLineFailure } from "../command-line/command-line-failure.ts";
import {
  createRunLoadFailure,
  type RunLoadFailure,
  type RunLoadFailureSource,
} from "./run-load-failure.ts";

export type NotReadyYetSource = Extract<CommandLineFailure, { readonly kind: "not-ready-yet" }>;

export type RunFailureSource = RunLoadFailureSource | NotReadyYetSource;

export const createRunFailure = (request: { readonly source: RunFailureSource }): RunLoadFailure =>
  request.source.kind === "not-ready-yet"
    ? { context: "command-line", failure: request.source }
    : createRunLoadFailure({ source: request.source });

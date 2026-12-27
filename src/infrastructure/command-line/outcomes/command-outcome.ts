import type { ExitCode } from "../../../application/ports/host/process-port.ts";
import type { LoadFailure } from "../../../domain/command-line/load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import { mapLoadFailureToText } from "../../printed-report/load-failures/load-failure-text.ts";

export type CommandOutcome = {
  readonly code: ExitCode;
  readonly text: string;
};

export const LOAD_FAILURE_CODE = 2;

export const loadFailureOutcome = (request: { readonly failure: LoadFailure }): CommandOutcome => ({
  code: LOAD_FAILURE_CODE,
  text: mapLoadFailureToText(request),
});

export const mapProjectionWritesToOutcome = (request: {
  readonly writes: readonly ProjectionWrite[];
}): CommandOutcome => ({
  code: 0,
  text: request.writes.map((write) => `${write.path} ${write.effect}\n`).join(""),
});

export const versionCommandOutcome = (request: {
  readonly result: Result<string, LoadFailure>;
}): CommandOutcome =>
  request.result.outcome === "failed"
    ? loadFailureOutcome({ failure: request.result.error })
    : { code: 0, text: `${request.result.value}\n` };

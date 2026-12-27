import { z } from "zod";

import type { NamedEngineFailure } from "../../../../application/ports/engine/engine-port.ts";
import type {
  RunnerInvalid,
  RunnerLocation,
  RunnerModuleOf,
} from "../../../../application/ports/engine/runner-location.ts";
import type { Result } from "../../../../domain/result.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import {
  rejectedCall,
  type RunnerFailures,
  createInvalidOutputFailure,
} from "../../../../domain/runner/runner-failure.ts";

export type RunnerFailed = Extract<NamedEngineFailure, { readonly kind: "runner-failed" }>;

export const createRunnerInvalid = (request: {
  readonly mechanism: EngineId;
  readonly detail: string;
}): Result<never, RunnerInvalid> => ({
  outcome: "failed",
  error: { kind: "runner-invalid", mechanism: request.mechanism, detail: request.detail },
});

export const createRunnerFailed = (request: {
  readonly mechanism: EngineId;
  readonly failures: RunnerFailures;
}): Result<never, RunnerFailed> => ({
  outcome: "failed",
  error: { kind: "runner-failed", mechanism: request.mechanism, failures: request.failures },
});

export const loadRunnerModule = async <Module>(request: {
  readonly runnerModuleOf: RunnerModuleOf;
  readonly location: RunnerLocation;
  readonly schema: z.ZodType<Module>;
}): Promise<Result<Module, RunnerInvalid | RunnerFailed>> => {
  const { mechanism } = request.location;
  const loaded = await request.runnerModuleOf(request.location);
  if (loaded.outcome === "failed") {
    return loaded.error.kind === "runner-failed"
      ? { outcome: "failed", error: loaded.error }
      : createRunnerInvalid({ mechanism, detail: loaded.error.detail });
  }
  const parsed = request.schema.safeParse(loaded.value);
  return parsed.success
    ? { outcome: "ok", value: parsed.data }
    : createRunnerInvalid({ mechanism, detail: z.prettifyError(parsed.error) });
};

export const runRunnerCall = async <Value>(request: {
  readonly mechanism: EngineId;
  readonly call: () => unknown;
  readonly schema: z.ZodType<Result<Value, RunnerFailures>>;
}): Promise<Result<Value, RunnerFailed>> => {
  const { mechanism } = request;
  const returned = await Promise.resolve()
    .then(() => request.call())
    .catch((thrown: unknown) => ({ outcome: "failed", error: [rejectedCall({ thrown }).error] }));
  const parsed = request.schema.safeParse(returned);
  if (!parsed.success) {
    const failure = createInvalidOutputFailure({ detail: z.prettifyError(parsed.error) }).error;
    return createRunnerFailed({ mechanism, failures: [failure] });
  }
  return parsed.data.outcome === "failed"
    ? createRunnerFailed({ mechanism, failures: parsed.data.error })
    : parsed.data;
};

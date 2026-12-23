import type { z } from "zod";

import type { NamedEngineFailure } from "../../../../application/ports/engine/engine-port.ts";
import type {
  RunnerInvalid,
  RunnerLocation,
  RunnerModuleOf,
} from "../../../../application/ports/engine/runner-location.ts";
import type { Result } from "../../../../domain/result.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import {
  createInvalidOutputFailure,
  createRejectedCallFailure,
  type RunnerFailures,
} from "../../../../domain/runner/runner-failure.ts";
import type { RunnerModuleFault } from "../../../../domain/runner/runner-module-fault.ts";
import { readDocumentFields } from "../../../content-files/document-fields.ts";

export type RunnerFailed = Extract<NamedEngineFailure, { readonly kind: "runner-failed" }>;

export const createRunnerInvalid = (request: {
  readonly mechanism: EngineId;
  readonly fault: RunnerModuleFault;
}): Result<never, RunnerInvalid> => ({
  outcome: "failed",
  error: { kind: "runner-invalid", mechanism: request.mechanism, fault: request.fault },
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
      : createRunnerInvalid({ mechanism, fault: loaded.error });
  }
  const read = readDocumentFields({ schema: request.schema, document: loaded.value });
  return read.outcome === "ok"
    ? read
    : createRunnerInvalid({ mechanism, fault: { kind: "module-refused", fields: read.error } });
};

export const runRunnerCall = async <Value>(request: {
  readonly mechanism: EngineId;
  readonly call: () => unknown;
  readonly schema: z.ZodType<Result<Value, RunnerFailures>>;
}): Promise<Result<Value, RunnerFailed>> => {
  const { mechanism } = request;
  const returned = await Promise.resolve()
    .then(() => request.call())
    .catch((thrown: unknown) => ({
      outcome: "failed",
      error: [createRejectedCallFailure({ thrown }).error],
    }));
  const read = readDocumentFields({ schema: request.schema, document: returned });
  if (read.outcome === "failed") {
    const failure = createInvalidOutputFailure({
      fault: { kind: "output-refused", fields: read.error },
    });
    return createRunnerFailed({ mechanism, failures: [failure.error] });
  }
  return read.value.outcome === "failed"
    ? createRunnerFailed({ mechanism, failures: read.value.error })
    : read.value;
};

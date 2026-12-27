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

export type RunnerFailed = Extract<NamedEngineFailure, { readonly kind: "engine-failed" }>;

export const createRunnerInvalid = (request: {
  readonly engine: EngineId;
  readonly fault: RunnerModuleFault;
}): Result<never, RunnerInvalid> => ({
  outcome: "failed",
  error: { kind: "engine-invalid", engine: request.engine, fault: request.fault },
});

export const createRunnerFailed = (request: {
  readonly engine: EngineId;
  readonly failures: RunnerFailures;
}): Result<never, RunnerFailed> => ({
  outcome: "failed",
  error: { kind: "engine-failed", engine: request.engine, failures: request.failures },
});

export const loadRunnerModule = async <Module>(request: {
  readonly runnerModuleOf: RunnerModuleOf;
  readonly location: RunnerLocation;
  readonly schema: z.ZodType<Module>;
}): Promise<Result<Module, RunnerInvalid | RunnerFailed>> => {
  const { engine } = request.location;
  const loaded = await request.runnerModuleOf(request.location);
  if (loaded.outcome === "failed") {
    return loaded.error.kind === "engine-failed"
      ? { outcome: "failed", error: loaded.error }
      : createRunnerInvalid({ engine, fault: loaded.error });
  }
  const read = readDocumentFields({ schema: request.schema, document: loaded.value });
  return read.outcome === "ok"
    ? read
    : createRunnerInvalid({ engine, fault: { kind: "module-refused", fields: read.error } });
};

export const runRunnerCall = async <Value>(request: {
  readonly engine: EngineId;
  readonly call: () => unknown;
  readonly schema: z.ZodType<Result<Value, RunnerFailures>>;
}): Promise<Result<Value, RunnerFailed>> => {
  const { engine } = request;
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
    return createRunnerFailed({ engine, failures: [failure.error] });
  }
  return read.value.outcome === "failed"
    ? createRunnerFailed({ engine, failures: read.value.error })
    : read.value;
};

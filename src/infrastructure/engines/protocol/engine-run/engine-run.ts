import { z } from "zod";

import type {
  NamedEnginePort,
  NamedEngineLocation,
  NamedEngineFailure,
} from "../../../../application/ports/engine/engine-port.ts";
import type {
  NamedEngineRun,
  NamedEngineRunRequest,
  NamedEslintRunRequest,
} from "../../../../application/ports/engine/engine-run.ts";
import type {
  RunnerInvalid,
  RunnerLocation,
  RunnerModuleOf,
} from "../../../../application/ports/engine/runner-location.ts";
import type { Result } from "../../../../domain/result.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import { checkedObservations } from "../../../../domain/runner/checked-observations.ts";
import type { ProjectionEntry } from "../../../../domain/runner/checks-run-report.ts";
import {
  rejectedCall,
  type RunnerFailure,
  runnerInvalidOutput,
} from "../../../../domain/runner/runner-failure.ts";
import {
  checksProjectResultSchema,
  decodeUnscopedChecksReport,
  namedChecksRunResultSchema,
  namedChecksRunnerModuleSchema,
  type RunnerFileScope,
} from "../checks/checks-runner-module-schema.ts";
import type { NamedChecksRunReport } from "../checks/checks-runner-types.ts";
type NamedOutcome<Value> = Result<Value, NamedEngineFailure>;

const invalid = (request: {
  readonly mechanism: EngineId;
  readonly detail: string;
}): Result<never, RunnerInvalid> => ({
  outcome: "failed",
  error: { kind: "runner-invalid", mechanism: request.mechanism, detail: request.detail },
});

const runnerFailed = (request: {
  readonly mechanism: EngineId;
  readonly failure: RunnerFailure;
}): NamedOutcome<never> => ({
  outcome: "failed",
  error: { kind: "runner-failed", mechanism: request.mechanism, failure: request.failure },
});

type RunnerModulePorts = { readonly runnerModuleOf: RunnerModuleOf };

const returnedBy = (request: { readonly call: () => Promise<unknown> }): Promise<unknown> =>
  Promise.resolve()
    .then(request.call)
    .catch((thrown: unknown) => ({ outcome: "failed", error: rejectedCall({ thrown }).error }));

const invalidChecksOutput = (request: {
  readonly mechanism: EngineId;
  readonly error: z.ZodError;
}): NamedOutcome<never> =>
  runnerFailed({
    mechanism: request.mechanism,
    failure: runnerInvalidOutput({ detail: z.prettifyError(request.error) }).error,
  });

const NAMED_RUNNER_MODULE = z.object({ namedChecksRunner: namedChecksRunnerModuleSchema });

type ParsedNamedRunner = z.output<typeof namedChecksRunnerModuleSchema>;

type NamedEngineCall = {
  readonly mechanism: EngineId;
  readonly runner: ParsedNamedRunner;
  readonly request: NamedEngineRunRequest | NamedEslintRunRequest;
};

export const createRunnerLoader =
  (ports: RunnerModulePorts) =>
  async (request: RunnerLocation): Promise<Result<ParsedNamedRunner, RunnerInvalid>> => {
    const loaded = await ports.runnerModuleOf(request);
    if (loaded.outcome === "failed")
      return invalid({ mechanism: request.mechanism, detail: loaded.error.detail });
    const parsed = NAMED_RUNNER_MODULE.safeParse(loaded.value);
    return parsed.success
      ? { outcome: "ok", value: parsed.data.namedChecksRunner }
      : invalid({ mechanism: request.mechanism, detail: z.prettifyError(parsed.error) });
  };

const filesInScope = (scope: ParsedNamedRunner["fileScope"], request: NamedEngineRunRequest) =>
  scope === "tracked" ? request.trackedPaths : request.files;

const mapCallToRunnerRequest = (call: NamedEngineCall): NamedEngineRunRequest => ({
  ...call.request,
  bindings: call.request.bindings.filter(({ engine }) => engine === call.mechanism),
});

export type ReportingEngine = {
  readonly mechanism: EngineId;
  readonly fileScope: RunnerFileScope;
  readonly projectedKinds: NamedEngineRun["coverableKinds"];
};

export const mapReportToEngineRun = (request: {
  readonly engine: ReportingEngine;
  readonly requested: NamedEngineRunRequest;
  readonly report: NamedChecksRunReport;
}): NamedOutcome<NamedEngineRun> => {
  const { engine, requested, report } = request;
  const { inapplicable: reportedInapplicable, ...reportWithoutScope } = report;
  const files = filesInScope(engine.fileScope, requested);
  const observations = decodeUnscopedChecksReport(reportWithoutScope);
  const checked = checkedObservations({
    requested: { ...requested, files },
    report: {
      ...observations,
      inapplicable: reportedInapplicable,
    },
  });
  if (checked.outcome === "failed") {
    return runnerFailed({ mechanism: engine.mechanism, failure: checked.error });
  }
  const { inapplicable, ...bound } = checked.value;
  return {
    outcome: "ok",
    value: {
      ...observations,
      ...bound,
      mechanism: engine.mechanism,
      coverableKinds: engine.projectedKinds,
      coverage: { kind: "scoped", candidateFiles: files, inapplicable },
      comparedOutputs: [],
    },
  };
};

const runNamedEngine = async (call: NamedEngineCall): Promise<NamedOutcome<NamedEngineRun>> => {
  const requested = mapCallToRunnerRequest(call);
  const parsed = namedChecksRunResultSchema.safeParse(
    await returnedBy({ call: () => call.runner.run(requested) }),
  );
  if (!parsed.success) {
    return invalidChecksOutput({ mechanism: call.mechanism, error: parsed.error });
  }
  if (parsed.data.outcome === "failed") {
    return runnerFailed({ mechanism: call.mechanism, failure: parsed.data.error });
  }
  return mapReportToEngineRun({
    engine: {
      mechanism: call.mechanism,
      fileScope: call.runner.fileScope,
      projectedKinds: call.runner.projectedKinds,
    },
    requested,
    report: parsed.data.value,
  });
};

const projectNamedEngine = async (
  call: NamedEngineCall,
): Promise<NamedOutcome<readonly ProjectionEntry[]>> => {
  const parsed = checksProjectResultSchema.safeParse(
    await returnedBy({ call: () => call.runner.project(mapCallToRunnerRequest(call)) }),
  );
  if (!parsed.success) {
    return invalidChecksOutput({ mechanism: call.mechanism, error: parsed.error });
  }
  return parsed.data.outcome === "failed"
    ? runnerFailed({ mechanism: call.mechanism, failure: parsed.data.error })
    : parsed.data;
};

const bindRunner = (location: NamedEngineLocation, runner: ParsedNamedRunner) => {
  const { mechanism } = location;
  const createCall = (request: NamedEngineRunRequest): NamedEngineCall => ({
    mechanism,
    runner,
    request:
      location.mechanism === "eslint"
        ? { ...request, projectionKind: location.projectionKind }
        : request,
  });
  return {
    run: (request: NamedEngineRunRequest): Promise<NamedOutcome<NamedEngineRun>> =>
      runNamedEngine(
        createCall(
          mechanism === "walker"
            ? { ...request, trackedPaths: filesInScope(runner.fileScope, request) }
            : request,
        ),
      ),
    project: (request: NamedEngineRunRequest) => projectNamedEngine(createCall(request)),
  };
};

export const createNamedEnginePort = (ports: RunnerModulePorts): NamedEnginePort => {
  const load = createRunnerLoader(ports);
  return {
    load: async (location) => {
      const { mechanism, installRoot, moduleExtension, modules, path } = location;
      const runner = await load({ mechanism, installRoot, moduleExtension, modules, path });
      if (runner.outcome === "failed") return runner;
      return { outcome: "ok", value: bindRunner(location, runner.value) };
    },
  };
};

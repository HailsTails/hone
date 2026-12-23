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
import { createBoundObservations } from "../../../../domain/runner/checked-observations.ts";
import type { ProjectionEntry } from "../../../../domain/runner/checks-run-report.ts";
import {
  checksProjectResultSchema,
  decodeUnscopedChecksReport,
  namedChecksRunResultSchema,
  namedChecksRunnerModuleSchema,
  type RunnerFileScope,
} from "../checks/checks-runner-module-schema.ts";
import type { NamedChecksRunReport } from "../checks/checks-runner-types.ts";
import {
  createRunnerFailed,
  loadRunnerModule,
  type RunnerFailed,
  runRunnerCall,
} from "../runner-module/runner-outcome.ts";
type NamedOutcome<Value> = Result<Value, NamedEngineFailure>;

type RunnerModulePorts = { readonly runnerModuleOf: RunnerModuleOf };

const NAMED_RUNNER_MODULE = z.object({ namedChecksRunner: namedChecksRunnerModuleSchema });

type ParsedNamedRunner = z.output<typeof namedChecksRunnerModuleSchema>;

type NamedEngineCall = {
  readonly mechanism: EngineId;
  readonly runner: ParsedNamedRunner;
  readonly request: NamedEngineRunRequest | NamedEslintRunRequest;
};

export const createRunnerLoader =
  (ports: RunnerModulePorts) =>
  async (
    request: RunnerLocation,
  ): Promise<Result<ParsedNamedRunner, RunnerInvalid | RunnerFailed>> => {
    const loaded = await loadRunnerModule({
      ...ports,
      location: request,
      schema: NAMED_RUNNER_MODULE,
    });
    return loaded.outcome === "failed"
      ? loaded
      : { outcome: "ok", value: loaded.value.namedChecksRunner };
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
  const checked = createBoundObservations({
    requested: { ...requested, files },
    report: {
      ...observations,
      inapplicable: reportedInapplicable,
    },
  });
  if (checked.outcome === "failed") {
    return createRunnerFailed({ mechanism: engine.mechanism, failures: [checked.error] });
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
  const report = await runRunnerCall({
    mechanism: call.mechanism,
    call: () => call.runner.run(requested),
    schema: namedChecksRunResultSchema,
  });
  if (report.outcome === "failed") return report;
  return mapReportToEngineRun({
    engine: {
      mechanism: call.mechanism,
      fileScope: call.runner.fileScope,
      projectedKinds: call.runner.projectedKinds,
    },
    requested,
    report: report.value,
  });
};

const projectNamedEngine = async (
  call: NamedEngineCall,
): Promise<NamedOutcome<readonly ProjectionEntry[]>> =>
  runRunnerCall({
    mechanism: call.mechanism,
    call: () => call.runner.project(mapCallToRunnerRequest(call)),
    schema: checksProjectResultSchema,
  });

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

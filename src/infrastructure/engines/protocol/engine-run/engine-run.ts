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
import { typescriptFilesOf } from "../../../../domain/repository/checked-tree.ts";
import type { Result } from "../../../../domain/result.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import { createBoundObservations } from "../../../../domain/runner/checked-observations.ts";
import type { ProjectionEntry } from "../../../../domain/runner/checks-run-report.ts";
import type { JudgedBinding } from "../../../../domain/runner/judged-binding.ts";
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
  readonly engine: EngineId;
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

export const mapJudgedToScope = (request: {
  readonly scope: RunnerFileScope;
  readonly judged: readonly JudgedBinding[];
}): readonly JudgedBinding[] =>
  request.judged.map(({ binding, files }) => ({
    binding,
    files: request.scope === "tracked" ? files : typescriptFilesOf({ tracked: files }),
  }));

const mapCallToRunnerRequest = (call: NamedEngineCall): NamedEngineRunRequest => ({
  ...call.request,
  judged: mapJudgedToScope({
    scope: call.runner.fileScope,
    judged: call.request.judged.filter(({ binding }) => binding.engine === call.engine),
  }),
});

export type ReportingEngine = {
  readonly engine: EngineId;
  readonly fileScope: RunnerFileScope;
  readonly projectedKinds: NamedEngineRun["coverableKinds"];
};

export const mapReportToEngineRun = (request: {
  readonly engine: ReportingEngine;
  readonly requested: NamedEngineRunRequest;
  readonly report: NamedChecksRunReport;
}): NamedOutcome<NamedEngineRun> => {
  const { engine, requested, report } = request;
  const judged = mapJudgedToScope({ scope: engine.fileScope, judged: requested.judged });
  const files = [...new Set(judged.flatMap((judgedBinding) => judgedBinding.files))];
  const checked = createBoundObservations({ requested: { judged }, report });
  if (checked.outcome === "failed") {
    return createRunnerFailed({ engine: engine.engine, failures: [checked.error] });
  }
  const { withoutTypes: _withoutTypes, inapplicable: _inapplicable, ...found } = report;
  const { inapplicable, ...bound } = checked.value;
  return {
    outcome: "ok",
    value: {
      ...decodeUnscopedChecksReport({ ...found, ...bound }),
      engine: engine.engine,
      coverableKinds: engine.projectedKinds,
      coverage: { kind: "scoped", candidateFiles: files, inapplicable },
      comparedOutputs: [],
    },
  };
};

const runNamedEngine = async (call: NamedEngineCall): Promise<NamedOutcome<NamedEngineRun>> => {
  const requested = mapCallToRunnerRequest(call);
  const report = await runRunnerCall({
    engine: call.engine,
    call: () => call.runner.run(requested),
    schema: namedChecksRunResultSchema,
  });
  if (report.outcome === "failed") return report;
  return mapReportToEngineRun({
    engine: {
      engine: call.engine,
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
    engine: call.engine,
    call: () => call.runner.project(mapCallToRunnerRequest(call)),
    schema: checksProjectResultSchema,
  });

const bindRunner = (location: NamedEngineLocation, runner: ParsedNamedRunner) => {
  const { engine } = location;
  const createCall = (request: NamedEngineRunRequest): NamedEngineCall => ({
    engine,
    runner,
    request:
      location.engine === "eslint"
        ? { ...request, projectionKind: location.projectionKind }
        : request,
  });
  return {
    run: (request: NamedEngineRunRequest): Promise<NamedOutcome<NamedEngineRun>> =>
      runNamedEngine(createCall(request)),
    project: (request: NamedEngineRunRequest) => projectNamedEngine(createCall(request)),
  };
};

export const createNamedEnginePort = (ports: RunnerModulePorts): NamedEnginePort => {
  const load = createRunnerLoader(ports);
  return {
    load: async (location) => {
      const { engine, installRoot, moduleExtension, modules, path } = location;
      const runner = await load({ engine, installRoot, moduleExtension, modules, path });
      if (runner.outcome === "failed") return runner;
      return { outcome: "ok", value: bindRunner(location, runner.value) };
    },
  };
};

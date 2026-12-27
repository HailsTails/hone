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
  NamedWalkerRunRequest,
} from "../../../../application/ports/engine/engine-run.ts";
import type {
  RunnerInvalid,
  RunnerLocation,
  RunnerModuleOf,
} from "../../../../application/ports/engine/runner-location.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { listVendoredChangePaths } from "../../../../domain/repository/vendored-changes.ts";
import type { Result } from "../../../../domain/result.ts";
import type { EngineId } from "../../../../domain/rule-set/identifier-types.ts";
import { createBoundObservations } from "../../../../domain/runner/checked-observations.ts";
import type { ProjectionEntry } from "../../../../domain/runner/checks-run-report.ts";
import { createConventionReaders } from "../../../../domain/settings/checks-reading-convention.ts";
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
  readonly request: NamedEngineRunRequest | NamedEslintRunRequest | NamedWalkerRunRequest;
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
  bindings: call.request.bindings.filter(({ engine }) => engine === call.engine),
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
  readonly vendoredPaths: readonly RepoPath[];
}): NamedOutcome<NamedEngineRun> => {
  const { engine, requested, report, vendoredPaths } = request;
  const files = filesInScope(engine.fileScope, requested);
  const checked = createBoundObservations({
    requested: { ...requested, files, vendoredPaths },
    report,
  });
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

const mapCallToVendoredPaths = ({ request }: NamedEngineCall): readonly RepoPath[] =>
  "readVendoredChanges" in request &&
  createConventionReaders({ checks: request.bindings, convention: "vendored" }).size > 0
    ? listVendoredChangePaths(request.readVendoredChanges())
    : [];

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
    vendoredPaths: mapCallToVendoredPaths(call),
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

const mapRunToLocated = (request: {
  readonly location: NamedEngineLocation;
  readonly run: NamedEngineRunRequest;
}): NamedEngineCall["request"] => {
  const { location, run } = request;
  switch (location.engine) {
    case "eslint":
      return { ...run, projectionKind: location.projectionKind };
    case "walker":
      return { ...run, readVendoredChanges: location.readVendoredChanges };
    case "oxlint":
      return run;
  }
};

const bindRunner = (location: NamedEngineLocation, runner: ParsedNamedRunner) => {
  const { engine } = location;
  const createCall = (request: NamedEngineRunRequest): NamedEngineCall => ({
    engine,
    runner,
    request: mapRunToLocated({ location, run: request }),
  });
  return {
    run: (request: NamedEngineRunRequest): Promise<NamedOutcome<NamedEngineRun>> =>
      runNamedEngine(
        createCall(
          engine === "walker"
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
      const { engine, installRoot, moduleExtension, modules, path } = location;
      const runner = await load({ engine, installRoot, moduleExtension, modules, path });
      if (runner.outcome === "failed") return runner;
      return { outcome: "ok", value: bindRunner(location, runner.value) };
    },
  };
};

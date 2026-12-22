import type {
  NamedEngineRunRequest,
  NamedEslintRunRequest,
} from "../../../../application/ports/engine/engine-run.ts";
import type {
  VersionOneProjectionPlatform,
  VersionOneProjectionPort,
} from "../../../../application/ports/upgrade/version-one-projection-port.ts";
import type { Result } from "../../../../domain/result.ts";
import {
  mapFailureToFailures,
  type RunnerFailure,
  type RunnerFailures,
} from "../../../../domain/runner/runner-failure.ts";
import type { NativeException } from "../../../../domain/runner/runner-result-types.ts";
import type { RunnerFileScope } from "../../protocol/checks/checks-runner-module-schema.ts";
import type {
  NamedChecksRunner,
  NamedConfigurationRun,
} from "../../protocol/checks/checks-runner-types.ts";
import {
  buildOnceOnToolchain,
  runOnBuilt,
  toolchainBoundNamedChecksRunner,
} from "../../protocol/toolchain/toolchain-bound-runner.ts";
import type { ToolchainLoad } from "../../protocol/toolchain/toolchain-load.ts";
import { createGatheredFailures } from "../../protocol/toolchain/toolchain-requirement.ts";
import type { EslintPlatformPorts } from "./checks-runner/checks-ports.ts";
import {
  createRequestChecksRunner,
  createChecksRunnerPorts,
  runNamedConfiguration,
} from "./checks-runner/checks-runner.ts";
import {
  createVersionOneProjectionPort,
  ESLINT_PROJECTED_KINDS,
} from "./embedded-runner/create-eslint-runner.ts";
import type { ReusedRuleSourcesPort } from "./pieces/reused-rule-sources-port.ts";
import {
  createProjectedNamedChecks,
  mapProjectedChecksToReusedSources,
  mapProjectionFailureToRunnerFailure,
} from "./projection/projected-checks.ts";
import type { EslintProjectionFiles } from "./projection/projection-kinds.ts";
import { createEslintPort, type EslintToolchain } from "./toolchain/eslint-instance.ts";

export type EslintRunnerModule = {
  readonly namedChecksRunner: NamedChecksRunner<NamedEslintRunRequest> & {
    readonly fileScope: RunnerFileScope;
    readonly projectedKinds: readonly NativeException["kind"][];
  };
  readonly namedConfigurationRun: NamedConfigurationRun;
  readonly versionOneProjectionOver: (
    platform: VersionOneProjectionPlatform,
  ) => VersionOneProjectionPort;
};

type ChecksRunnerRequest = Parameters<typeof createRequestChecksRunner>[0];

type EslintRunnerModuleRequest = {
  readonly toolchain: ToolchainLoad<EslintToolchain>;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
  readonly platform: Omit<EslintPlatformPorts, "eslint">;
  readonly projectionFiles: Result<EslintProjectionFiles, RunnerFailure>;
};

type LoadedRunner = {
  readonly toolchain: EslintToolchain;
  readonly projectionFiles: EslintProjectionFiles;
};

const loadRunner = (request: EslintRunnerModuleRequest): ToolchainLoad<LoadedRunner> => {
  if (request.projectionFiles.outcome === "failed") {
    return Promise.resolve({ outcome: "failed", error: [request.projectionFiles.error] });
  }
  const { value: projectionFiles } = request.projectionFiles;
  return request.toolchain.then((loaded) =>
    loaded.outcome === "failed"
      ? loaded
      : { outcome: "ok", value: { toolchain: loaded.value, projectionFiles } },
  );
};

const mapLoadedToRequest = (request: {
  readonly loaded: LoadedRunner;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
  readonly platform: Omit<EslintPlatformPorts, "eslint">;
}): ChecksRunnerRequest => {
  const platform = {
    ...request.platform,
    eslint: createEslintPort({
      toolchain: request.loaded.toolchain,
      reusedRuleSources: request.reusedRuleSources,
    }),
  };
  return {
    platform,
    ports: createChecksRunnerPorts(platform),
    projectionFiles: request.loaded.projectionFiles,
  };
};

const mapToolchainFailureToRunFailure = async (request: {
  readonly failures: RunnerFailures;
  readonly run: NamedEngineRunRequest;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
}): Promise<Result<never, RunnerFailures>> => {
  const projected = createProjectedNamedChecks({
    checks: request.run.checks ?? [],
    bindings: request.run.bindings,
  });
  if (projected.outcome === "failed") {
    return {
      outcome: "failed",
      error: createGatheredFailures({
        failures: [
          ...request.failures,
          mapProjectionFailureToRunnerFailure({ failure: projected.error }),
        ],
      }),
    };
  }
  const peers = await request.reusedRuleSources.readPeers({
    sources: mapProjectedChecksToReusedSources({ projected: projected.value }),
  });
  return {
    outcome: "failed",
    error: createGatheredFailures({
      failures: [...request.failures, ...(peers.outcome === "failed" ? peers.error : [])],
    }),
  };
};

const runOnToolchain = <Run extends NamedEngineRunRequest, Value>(request: {
  readonly loaded: ToolchainLoad<LoadedRunner>;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
  readonly run: Run;
  readonly act: (run: Run) => Promise<Result<Value, RunnerFailures>>;
}): Promise<Result<Value, RunnerFailures>> =>
  request.loaded.then((loaded) =>
    loaded.outcome === "failed"
      ? mapToolchainFailureToRunFailure({
          failures: loaded.error,
          run: request.run,
          reusedRuleSources: request.reusedRuleSources,
        })
      : request.act(request.run),
  );

const createFailedVersionOneProjectionPort = (request: {
  readonly failure: Result<never, RunnerFailures>;
}): VersionOneProjectionPort => ({
  inspect: () => Promise.resolve(request.failure),
  prepare: () => Promise.resolve(request.failure),
  mapImportsToVersionTwo: () => Promise.resolve(request.failure),
});

const bindVersionOneProjection =
  (projectionFiles: Result<EslintProjectionFiles, RunnerFailure>) =>
  (platform: VersionOneProjectionPlatform): VersionOneProjectionPort =>
    projectionFiles.outcome === "failed"
      ? createFailedVersionOneProjectionPort({ failure: mapFailureToFailures(projectionFiles) })
      : createVersionOneProjectionPort({
          ...platform,
          projectionFile: projectionFiles.value.versionOne,
        });

export const createEslintRunnerModule = (
  request: EslintRunnerModuleRequest,
): EslintRunnerModule => {
  const loaded = loadRunner(request);
  const checksRequest = buildOnceOnToolchain({
    toolchain: loaded,
    runnerOf: (ready) => mapLoadedToRequest({ ...request, loaded: ready }),
  });
  const namedChecksRunner = toolchainBoundNamedChecksRunner({
    fileScope: "typescript",
    toolchain: checksRequest,
    projectedKinds: ESLINT_PROJECTED_KINDS,
    runnerOf: createRequestChecksRunner,
  });
  return {
    namedChecksRunner: {
      ...namedChecksRunner,
      run: (run) => runOnToolchain({ ...request, loaded, run, act: namedChecksRunner.run }),
      project: (run) => runOnToolchain({ ...request, loaded, run, act: namedChecksRunner.project }),
    },
    namedConfigurationRun: ({ run, names }) =>
      runOnToolchain({
        ...request,
        loaded,
        run,
        act: () =>
          runOnBuilt({
            runner: checksRequest,
            act: (ready) => runNamedConfiguration({ ...ready, run, names }),
          }),
      }),
    versionOneProjectionOver: bindVersionOneProjection(request.projectionFiles),
  };
};

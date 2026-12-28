import type {
  NamedEngineRunRequest,
  NamedEslintRunRequest,
} from "../../../../application/ports/engine/engine-run.ts";
import type {
  ProjectionSteps,
  ProjectionStepsPlatform,
} from "../../../../application/ports/engine/projection-steps.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import { mapJudgedToBindings } from "../../../../domain/runner/judged-binding.ts";
import type { RunnerFailures } from "../../../../domain/runner/runner-failure.ts";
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
import { createProjectionSteps } from "./config-roots/projection-steps.ts";
import { type EslintToolchain } from "./eslint-port/eslint-surface.ts";
import { createEslintPort } from "./eslint-port/surface-port.ts";
import { createEslintBindings } from "./pieces/eslint-binding.ts";
import type { ReusedRuleSourcesPort } from "./pieces/reused-rule-sources-port.ts";
import {
  createProjectedNamedChecks,
  mapProjectedChecksToReusedSources,
  mapProjectionFailureToRunnerFailure,
} from "./projection/projected-checks.ts";
import type { EslintProjectionFiles } from "./projection/projection-kinds.ts";

export type EslintRunnerModule = {
  readonly namedChecksRunner: NamedChecksRunner<NamedEslintRunRequest> & {
    readonly fileScope: RunnerFileScope;
    readonly projectedKinds: readonly CheckNativeException["kind"][];
  };
  readonly namedConfigurationRun: NamedConfigurationRun;
  readonly projectionSteps: (platform: ProjectionStepsPlatform) => ProjectionSteps;
};

export const ESLINT_PROJECTED_KINDS: readonly CheckNativeException["kind"][] = [
  "config-override",
  "inline-disable",
];

type ChecksRunnerRequest = Parameters<typeof createRequestChecksRunner>[0];

type EslintRunnerModuleRequest = {
  readonly toolchain: ToolchainLoad<EslintToolchain>;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
  readonly platform: Omit<EslintPlatformPorts, "eslint">;
  readonly projectionFiles: EslintProjectionFiles;
};

const mapToolchainToRequest = (request: {
  readonly toolchain: EslintToolchain;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
  readonly platform: Omit<EslintPlatformPorts, "eslint">;
  readonly projectionFiles: EslintProjectionFiles;
}): ChecksRunnerRequest => {
  const platform = {
    ...request.platform,
    eslint: createEslintPort({
      toolchain: request.toolchain,
      reusedRuleSources: request.reusedRuleSources,
    }),
  };
  return {
    platform,
    ports: createChecksRunnerPorts(platform),
    projectionFiles: request.projectionFiles,
  };
};

const mapToolchainFailureToRunFailure = async (request: {
  readonly failures: RunnerFailures;
  readonly run: NamedEngineRunRequest;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
}): Promise<Result<never, RunnerFailures>> => {
  const eslintBindings = createEslintBindings({ bindings: mapJudgedToBindings(request.run) });
  const projected =
    eslintBindings.outcome === "failed"
      ? eslintBindings
      : createProjectedNamedChecks({
          checks: request.run.checks ?? [],
          eslintBindings: eslintBindings.value,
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
  readonly loaded: ToolchainLoad<EslintToolchain>;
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

export const createEslintRunnerModule = (
  request: EslintRunnerModuleRequest,
): EslintRunnerModule => {
  const loaded = request.toolchain;
  const checksRequest = buildOnceOnToolchain({
    toolchain: loaded,
    runnerOf: (toolchain) => mapToolchainToRequest({ ...request, toolchain }),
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
    projectionSteps: createProjectionSteps,
  };
};

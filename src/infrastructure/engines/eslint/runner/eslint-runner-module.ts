import type { NamedEslintRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { Result } from "../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { NativeException } from "../../../../domain/runner/runner-result-types.ts";
import type { RunnerFileScope } from "../../protocol/checks/checks-runner-module-schema.ts";
import type {
  NamedChecksRunner,
  NamedConfigurationRun,
} from "../../protocol/checks/checks-runner-types.ts";
import { gatheredPeerFailure } from "../../protocol/toolchain/toolchain-requirement.ts";
import type { EslintPlatformPorts } from "./checks-runner/checks-ports.ts";
import {
  bindEslintChecksModule,
  checksRunnerOver,
  createChecksRunnerPorts,
  createProjectedRun,
} from "./checks-runner/checks-runner.ts";
import {
  ESLINT_PROJECTED_KINDS,
  versionOneProjectionOver,
} from "./embedded-runner/create-eslint-runner.ts";
import { mapPieceSettingsToReusedSources } from "./pieces/requested-sources.ts";
import type { ReusedRuleSourcesPort } from "./pieces/reused-rule-sources-port.ts";
import { createEslintPort, type EslintToolchain } from "./toolchain/eslint-instance.ts";

export type EslintRunnerModule = {
  readonly namedChecksRunner: NamedChecksRunner<NamedEslintRunRequest> & {
    readonly fileScope: RunnerFileScope;
    readonly projectedKinds: readonly NativeException["kind"][];
  };
  readonly namedConfigurationRun: NamedConfigurationRun;
  readonly versionOneProjectionOver: typeof versionOneProjectionOver;
};

type ChecksRunnerRequest = Parameters<typeof checksRunnerOver>[0];

type EslintRunnerModuleRequest = {
  readonly toolchain: Promise<Result<EslintToolchain, RunnerFailure>>;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
  readonly platform: Omit<EslintPlatformPorts, "eslint">;
};

const mapToolchainToRequest = (
  request: EslintRunnerModuleRequest,
): Promise<Result<ChecksRunnerRequest, RunnerFailure>> =>
  request.toolchain.then((loaded) => {
    if (loaded.outcome === "failed") return loaded;
    const platform = {
      ...request.platform,
      eslint: createEslintPort({
        toolchain: loaded.value,
        reusedRuleSources: request.reusedRuleSources,
      }),
    };
    return { outcome: "ok", value: { platform, ports: createChecksRunnerPorts(platform) } };
  });

const mapToolchainFailureToRunFailure = async (request: {
  readonly failure: RunnerFailure;
  readonly run: NamedEslintRunRequest;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
}): Promise<Result<never, RunnerFailure>> => {
  const peers = await request.reusedRuleSources.readPeers({
    sources: mapPieceSettingsToReusedSources({
      settings: request.run.bindings.map(({ settings }) => settings),
    }),
  });
  return {
    outcome: "failed",
    error: gatheredPeerFailure({
      failures: [request.failure, ...(peers.outcome === "failed" ? [peers.error] : [])],
    }),
  };
};

const createNamedConfigurationRun =
  (runner: Promise<Result<ChecksRunnerRequest, RunnerFailure>>): NamedConfigurationRun =>
  async ({ run, names }) => {
    const loaded = await runner;
    if (loaded.outcome === "failed") return loaded;
    return createProjectedRun(loaded.value)({
      run,
      names,
      projectionStatusOf: () => ({
        outcome: "ok",
        value: { projection: "current", projectionFile: names.configuration, slices: [] },
      }),
    });
  };

const runOnToolchain = <Value>(
  request: EslintRunnerModuleRequest & {
    readonly run: NamedEslintRunRequest;
    readonly act: (run: NamedEslintRunRequest) => Promise<Result<Value, RunnerFailure>>;
  },
): Promise<Result<Value, RunnerFailure>> =>
  request.toolchain.then((loaded) =>
    loaded.outcome === "failed"
      ? mapToolchainFailureToRunFailure({
          failure: loaded.error,
          run: request.run,
          reusedRuleSources: request.reusedRuleSources,
        })
      : request.act(request.run),
  );

export const eslintRunnerModuleOver = (request: EslintRunnerModuleRequest): EslintRunnerModule => {
  const runner = mapToolchainToRequest(request);
  const { namedChecksRunner } = bindEslintChecksModule({
    runner: runner.then((loaded) =>
      loaded.outcome === "failed"
        ? loaded
        : { outcome: "ok", value: checksRunnerOver(loaded.value) },
    ),
    projectedKinds: ESLINT_PROJECTED_KINDS,
  });
  return {
    namedChecksRunner: {
      ...namedChecksRunner,
      run: (run) => runOnToolchain({ ...request, run, act: namedChecksRunner.run }),
      project: (run) => runOnToolchain({ ...request, run, act: namedChecksRunner.project }),
    },
    namedConfigurationRun: createNamedConfigurationRun(runner),
    versionOneProjectionOver,
  };
};

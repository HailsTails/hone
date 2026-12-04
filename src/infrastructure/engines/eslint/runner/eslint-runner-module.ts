import type { NamedEslintRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { Result } from "../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { NativeException } from "../../../../domain/runner/runner-result-types.ts";
import type { RunnerFileScope } from "../../protocol/checks/checks-runner-module-schema.ts";
import type {
  NamedChecksRunner,
  NamedConfigurationRun,
} from "../../protocol/checks/checks-runner-types.ts";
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

const mapToolchainToRequest = (request: {
  readonly toolchain: Promise<Result<EslintToolchain, RunnerFailure>>;
  readonly platform: Omit<EslintPlatformPorts, "eslint">;
}): Promise<Result<ChecksRunnerRequest, RunnerFailure>> =>
  request.toolchain.then((loaded) => {
    if (loaded.outcome === "failed") return loaded;
    const platform = { ...request.platform, eslint: createEslintPort({ toolchain: loaded.value }) };
    return { outcome: "ok", value: { platform, ports: createChecksRunnerPorts(platform) } };
  });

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

export const eslintRunnerModuleOver = (request: {
  readonly toolchain: Promise<Result<EslintToolchain, RunnerFailure>>;
  readonly platform: Omit<EslintPlatformPorts, "eslint">;
}): EslintRunnerModule => {
  const runner = mapToolchainToRequest(request);
  return {
    ...bindEslintChecksModule({
      runner: runner.then((loaded) =>
        loaded.outcome === "failed"
          ? loaded
          : { outcome: "ok", value: checksRunnerOver(loaded.value) },
      ),
      projectedKinds: ESLINT_PROJECTED_KINDS,
    }),
    namedConfigurationRun: createNamedConfigurationRun(runner),
    versionOneProjectionOver,
  };
};

import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckNativeException } from "../../../../domain/runner/check-observations.ts";
import type { RunnerFailures } from "../../../../domain/runner/runner-failure.ts";
import type { RunnerFileScope } from "../checks/checks-runner-module-schema.ts";
import type { NamedChecksRunner } from "../checks/checks-runner-types.ts";
import type { ToolchainLoad } from "./toolchain-load.ts";

export const buildOnceOnToolchain = <Toolchain, Runner>(request: {
  readonly toolchain: ToolchainLoad<Toolchain>;
  readonly runnerOf: (toolchain: Toolchain) => Runner;
}): ToolchainLoad<Runner> =>
  request.toolchain.then((loaded) =>
    loaded.outcome === "failed" ? loaded : { outcome: "ok", value: request.runnerOf(loaded.value) },
  );

export const runOnBuilt = <Runner, Value>(request: {
  readonly runner: ToolchainLoad<Runner>;
  readonly act: (runner: Runner) => Promise<Result<Value, RunnerFailures>>;
}): Promise<Result<Value, RunnerFailures>> =>
  request.runner.then((built) => (built.outcome === "failed" ? built : request.act(built.value)));

export const toolchainBoundNamedChecksRunner = <
  Toolchain,
  Request extends NamedEngineRunRequest,
>(request: {
  readonly toolchain: ToolchainLoad<Toolchain>;
  readonly fileScope: RunnerFileScope;
  readonly projectedKinds: readonly CheckNativeException["kind"][];
  readonly runnerOf: (toolchain: Toolchain) => NamedChecksRunner<Request>;
}): NamedChecksRunner<Request> & {
  readonly fileScope: RunnerFileScope;
  readonly projectedKinds: readonly CheckNativeException["kind"][];
} => {
  const runner = buildOnceOnToolchain(request);
  return {
    fileScope: request.fileScope,
    projectedKinds: request.projectedKinds,
    run: (run) =>
      runner.then((built) => (built.outcome === "failed" ? built : built.value.run(run))),
    conform: (conform) => runOnBuilt({ runner, act: (built) => built.conform(conform) }),
    project: (project) =>
      runner.then((built) => (built.outcome === "failed" ? built : built.value.project(project))),
  };
};

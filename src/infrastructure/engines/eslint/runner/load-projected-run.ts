import type { Result } from "../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { EslintPlatformPorts } from "./checks-runner/checks-ports.ts";
import {
  createChecksRunnerPorts,
  createProjectedRun,
  type ProjectedRun,
} from "./checks-runner/checks-runner.ts";
import { createEslintPort } from "./toolchain/eslint-instance.ts";
import { type EslintToolchainPeers, loadEslintToolchain } from "./toolchain/eslint-toolchain.ts";

export const loadProjectedRun = async (request: {
  readonly peers: EslintToolchainPeers;
  readonly platform: Omit<EslintPlatformPorts, "eslint">;
}): Promise<Result<ProjectedRun, RunnerFailure>> => {
  const loaded = await loadEslintToolchain({ peers: request.peers });
  if (loaded.outcome === "failed") return loaded;
  const platform = { ...request.platform, eslint: createEslintPort({ toolchain: loaded.value }) };
  return {
    outcome: "ok",
    value: createProjectedRun({ platform, ports: createChecksRunnerPorts(platform) }),
  };
};

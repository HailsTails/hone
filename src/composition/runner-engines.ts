import type { RunnerModuleOf } from "../application/ports/engine/runner-location.ts";
import { createNamedEnginePort } from "../infrastructure/engines/protocol/engine-run/engine-run.ts";
import { mapRunnerModuleToProjectionSteps } from "../infrastructure/engines/protocol/projection/load-projection-steps.ts";
import { mapProjectionStepsToVersionOnePort } from "../infrastructure/upgrade/eslint-projection/version-one-eslint-projection.ts";
import type { ToolPorts } from "./tool-ports.ts";

export type RunnerEngines = Pick<ToolPorts, "namedEngine" | "versionOneProjectionOf">;

export const createRunnerEngines = (ports: {
  readonly runnerModuleOf: RunnerModuleOf;
}): RunnerEngines => ({
  namedEngine: createNamedEnginePort(ports),
  versionOneProjectionOf: mapProjectionStepsToVersionOnePort(
    mapRunnerModuleToProjectionSteps(ports),
  ),
});

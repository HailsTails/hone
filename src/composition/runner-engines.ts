import type { RunnerModuleOf } from "../application/ports/engine/runner-location.ts";
import { createNamedEnginePort } from "../infrastructure/engines/protocol/engine-run/engine-run.ts";
import { projectionStepsOver } from "../infrastructure/engines/protocol/projection/load-projection-steps.ts";
import { createVersionOneProjectionPortOf } from "../infrastructure/upgrade/eslint-projection/version-one-eslint-projection.ts";
import type { ToolPorts } from "./tool-ports.ts";

export type RunnerEngines = Pick<ToolPorts, "namedEngine" | "versionOneProjectionOf">;

export const runnerEnginesOver = (ports: {
  readonly runnerModuleOf: RunnerModuleOf;
}): RunnerEngines => ({
  namedEngine: createNamedEnginePort(ports),
  versionOneProjectionOf: createVersionOneProjectionPortOf(projectionStepsOver(ports)),
});

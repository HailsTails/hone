import type { RunnerModuleOf } from "../application/ports/engine/runner-location.ts";
import { createNamedEnginePort } from "../infrastructure/engines/protocol/engine-run/engine-run.ts";
import { versionOneProjectionPortOver } from "../infrastructure/engines/protocol/upgrade/load-version-one-projection.ts";
import type { ToolPorts } from "./tool-ports.ts";

export type RunnerEngines = Pick<ToolPorts, "namedEngine" | "versionOneProjectionOf">;

export const runnerEnginesOver = (ports: {
  readonly runnerModuleOf: RunnerModuleOf;
}): RunnerEngines => ({
  namedEngine: createNamedEnginePort(ports),
  versionOneProjectionOf: versionOneProjectionPortOver(ports),
});

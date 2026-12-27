import type { NamedEngineRun } from "../application/ports/engine/engine-run.ts";
import { moduleExtensionOf } from "../application/ports/host/module-extension.ts";
import type { ProcessPort } from "../application/ports/host/process-port.ts";
import type { ReplyPort } from "../application/ports/host/reply-port.ts";
import type { RequestPort } from "../application/ports/host/request-port.ts";
import { createBaseStage } from "../application/run/base-stages.ts";
import { measureEnginesOverTree } from "../application/run/tree-measurement.ts";
import type { RunLoadFailure } from "../domain/report/run-load-failure.ts";
import type { Result } from "../domain/result.ts";
import {
  type Measuring,
  runEnginesMeasurement,
} from "../infrastructure/engines/protocol/child-measurement/measurement-wire.ts";
import { INSTALLED_PORTS } from "./run-tool-command.ts";

const measureInProcess = (request: {
  readonly moduleUrl: string;
  readonly measuring: Measuring;
}): Promise<Result<readonly NamedEngineRun[], RunLoadFailure>> => {
  const { tree, ...locations } = request.measuring;
  const stages = {
    ...INSTALLED_PORTS.stagesOver({
      ports: INSTALLED_PORTS,
      locations: {
        ...locations,
        moduleExtension: moduleExtensionOf({ moduleUrl: request.moduleUrl }),
      },
    }),
    base: createBaseStage({ git: INSTALLED_PORTS.gitCommit, repoRoot: locations.repoRoot }),
  };
  return measureEnginesOverTree({ stages, tree });
};

export const runMeasurementProcess = (request: {
  readonly process: Pick<ProcessPort, "arguments">;
  readonly request: RequestPort;
  readonly reply: ReplyPort;
  readonly moduleUrl: string;
}): Promise<void> =>
  runEnginesMeasurement({
    process: request.process,
    request: request.request,
    reply: request.reply,
    measure: (measuring) => measureInProcess({ moduleUrl: request.moduleUrl, measuring }),
  });

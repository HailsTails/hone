import { z } from "zod";

import type { NamedEngineFailure } from "../../../../application/ports/engine/engine-port.ts";
import type {
  NamedEngineMeasurement,
  NamedEngineRunRequest,
} from "../../../../application/ports/engine/engine-run.ts";
import type {
  RunnerLocation,
  RunnerModuleOf,
} from "../../../../application/ports/engine/runner-location.ts";
import type { Result } from "../../../../domain/result.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import {
  mapJudgedToScope,
  mapReportToEngineRun,
  type ReportingEngine,
} from "../engine-run/engine-run.ts";
import { runnerFailuresSchema } from "../runner-module/runner-failure-schema.ts";
import { runnerCallSchema } from "../runner-module/runner-module-schema.ts";
import { loadRunnerModule, runRunnerCall } from "../runner-module/runner-outcome.ts";
import {
  namedChecksRunnerModuleSchema,
  namedChecksRunReportSchema,
} from "./checks-runner-module-schema.ts";
import type { ProjectedRunNames } from "./checks-runner-types.ts";

export type RunNamedConfiguration = (request: {
  readonly run: NamedEngineRunRequest;
  readonly names: ProjectedRunNames;
}) => Promise<Result<NamedEngineMeasurement, NamedEngineFailure>>;

const namedConfigurationModuleSchema = z.object({
  namedChecksRunner: namedChecksRunnerModuleSchema.pick({ fileScope: true, projectedKinds: true }),
  namedConfigurationRun: runnerCallSchema,
});

const namedConfigurationResultSchema = z.discriminatedUnion("outcome", [
  z
    .strictObject({
      outcome: z.literal("ok"),
      value: z
        .strictObject({
          report: namedChecksRunReportSchema,
          unappliedSlices: z.array(repoPathSchema).readonly(),
        })
        .readonly(),
    })
    .readonly(),
  z.strictObject({ outcome: z.literal("failed"), error: runnerFailuresSchema }).readonly(),
]);

const createRunNamedConfiguration =
  (request: {
    readonly engine: ReportingEngine;
    readonly call: (input: unknown) => Promise<unknown>;
  }): RunNamedConfiguration =>
  async ({ run, names }) => {
    const scoped = {
      ...run,
      judged: mapJudgedToScope({ scope: request.engine.fileScope, judged: run.judged }),
    };
    const measured = await runRunnerCall({
      engine: request.engine.engine,
      call: () => request.call({ run: scoped, names }),
      schema: namedConfigurationResultSchema,
    });
    if (measured.outcome === "failed") return measured;
    const report = mapReportToEngineRun({
      engine: request.engine,
      requested: scoped,
      report: measured.value.report,
    });
    return report.outcome === "failed"
      ? report
      : {
          outcome: "ok",
          value: { report: report.value, unappliedSlices: measured.value.unappliedSlices },
        };
  };

export const createNamedConfigurationRunLoader =
  (ports: { readonly runnerModuleOf: RunnerModuleOf; readonly location: RunnerLocation }) =>
  async (): Promise<Result<RunNamedConfiguration, NamedEngineFailure>> => {
    const loaded = await loadRunnerModule({ ...ports, schema: namedConfigurationModuleSchema });
    if (loaded.outcome === "failed") return loaded;
    return {
      outcome: "ok",
      value: createRunNamedConfiguration({
        engine: { engine: ports.location.engine, ...loaded.value.namedChecksRunner },
        call: loaded.value.namedConfigurationRun,
      }),
    };
  };

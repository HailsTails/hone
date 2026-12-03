import { z } from "zod";

import type { NamedEngineFailure } from "../../../../application/ports/engine/engine-port.ts";
import type {
  NamedEngineRun,
  NamedEngineRunRequest,
} from "../../../../application/ports/engine/engine-run.ts";
import type {
  RunnerLocation,
  RunnerModuleOf,
} from "../../../../application/ports/engine/runner-location.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import {
  rejectedCall,
  type RunnerFailure,
  runnerInvalidOutput,
} from "../../../../domain/runner/runner-failure.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { mapReportToEngineRun, type ReportingEngine } from "../engine-run/engine-run.ts";
import { runnerFailureSchema } from "../runner-module/runner-failure-schema.ts";
import { runnerCallSchema } from "../runner-module/runner-module-schema.ts";
import {
  namedChecksRunnerModuleSchema,
  namedChecksRunReportSchema,
} from "./checks-runner-module-schema.ts";
import type { ProjectedRunNames } from "./checks-runner-types.ts";

export type NamedConfigurationMeasurement = {
  readonly report: NamedEngineRun;
  readonly unappliedSlices: readonly RepoPath[];
};

export type RunNamedConfiguration = (request: {
  readonly run: NamedEngineRunRequest;
  readonly names: ProjectedRunNames;
}) => Promise<Result<NamedConfigurationMeasurement, NamedEngineFailure>>;

const MECHANISM = "eslint";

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
  z.strictObject({ outcome: z.literal("failed"), error: runnerFailureSchema }).readonly(),
]);

const runnerFailed = (failure: RunnerFailure): Result<never, NamedEngineFailure> => ({
  outcome: "failed",
  error: { kind: "runner-failed", mechanism: MECHANISM, failure },
});

const runnerInvalid = (detail: string): Result<never, NamedEngineFailure> => ({
  outcome: "failed",
  error: { kind: "runner-invalid", mechanism: MECHANISM, detail },
});

const createRunNamedConfiguration =
  (request: {
    readonly engine: ReportingEngine;
    readonly call: (input: unknown) => Promise<unknown>;
  }): RunNamedConfiguration =>
  async ({ run, names }) => {
    const returned = await Promise.resolve()
      .then(() => request.call({ run, names }))
      .catch((thrown: unknown) => ({ outcome: "failed", error: rejectedCall({ thrown }).error }));
    const parsed = namedConfigurationResultSchema.safeParse(returned);
    if (!parsed.success) {
      return runnerFailed(runnerInvalidOutput({ detail: z.prettifyError(parsed.error) }).error);
    }
    if (parsed.data.outcome === "failed") return runnerFailed(parsed.data.error);
    const report = mapReportToEngineRun({
      engine: request.engine,
      requested: run,
      report: parsed.data.value.report,
    });
    return report.outcome === "failed"
      ? report
      : {
          outcome: "ok",
          value: { report: report.value, unappliedSlices: parsed.data.value.unappliedSlices },
        };
  };

export const createNamedConfigurationRunLoader =
  (ports: {
    readonly runnerModuleOf: RunnerModuleOf;
    readonly location: Omit<RunnerLocation, "mechanism">;
  }) =>
  async (): Promise<Result<RunNamedConfiguration, NamedEngineFailure>> => {
    const loaded = await ports.runnerModuleOf({ ...ports.location, mechanism: MECHANISM });
    if (loaded.outcome === "failed") return runnerInvalid(loaded.error.detail);
    const parsed = namedConfigurationModuleSchema.safeParse(loaded.value);
    if (!parsed.success) return runnerInvalid(z.prettifyError(parsed.error));
    return {
      outcome: "ok",
      value: createRunNamedConfiguration({
        engine: { mechanism: MECHANISM, ...parsed.data.namedChecksRunner },
        call: parsed.data.namedConfigurationRun,
      }),
    };
  };

import type { NamedEngineFailure } from "../../../application/ports/engine/engine-port.ts";
import type { MeasureVersionOneProjection } from "../../../application/ports/upgrade/version-one-measurement.ts";
import type { Result } from "../../../domain/result.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import type { ProjectedRun } from "../../engines/eslint/runner/checks-runner/checks-runner.ts";
import { ESLINT_PROJECTED_KINDS } from "../../engines/eslint/runner/embedded-runner/create-eslint-runner.ts";
import {
  mapReportToEngineRun,
  type ReportingEngine,
} from "../../engines/protocol/engine-run/engine-run.ts";

const ESLINT: ReportingEngine = {
  mechanism: "eslint",
  fileScope: "typescript",
  projectedKinds: ESLINT_PROJECTED_KINDS,
};

const runnerFailed = (failure: RunnerFailure): Result<never, NamedEngineFailure> => ({
  outcome: "failed",
  error: { kind: "runner-failed", mechanism: ESLINT.mechanism, failure },
});

export const createVersionOneEslintMeasurement =
  (options: {
    readonly loadProjectedRun: () => Promise<Result<ProjectedRun, RunnerFailure>>;
  }): MeasureVersionOneProjection =>
  async ({ run, projection }) => {
    const projectedRun = await options.loadProjectedRun();
    if (projectedRun.outcome === "failed") return runnerFailed(projectedRun.error);
    const requested = {
      ...run,
      bindings: run.bindings.filter(({ engine }) => engine === ESLINT.mechanism),
    };
    const measured = await projectedRun.value({
      run: requested,
      names: {
        settingsFile: projection.settingsFile,
        configuration: projection.projectionFile,
        ruleIds: projection.rules,
        packageFiles: projection.packageFiles,
      },
      projectionStatusOf: () => ({
        outcome: "ok",
        value: { projection: "current", projectionFile: projection.projectionFile, slices: [] },
      }),
    });
    if (measured.outcome === "failed") return runnerFailed(measured.error);
    const report = mapReportToEngineRun({
      engine: ESLINT,
      requested,
      report: measured.value.report,
    });
    return report.outcome === "failed"
      ? report
      : {
          outcome: "ok",
          value: { report: report.value, unappliedSlices: measured.value.unappliedSlices },
        };
  };

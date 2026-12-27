import { answeredFilesOf } from "../../domain/records/answering/answered-files.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import { NO_BASE_REQUESTED } from "../../domain/repository/base-request.ts";
import type { Result } from "../../domain/result.ts";
import type { ProjectionEntry } from "../../domain/runner/checks-run-report.ts";
import { type VersionTwoStages, createVersionTwoInputs } from "../run/version-two-run.ts";

export const createVersionTwoProjection = async (request: {
  readonly stages: Omit<VersionTwoStages, "renamed" | "touched" | "engines" | "notInGit">;
}): Promise<Result<readonly ProjectionEntry[], RunLoadFailure>> => {
  const inputs = createVersionTwoInputs({ stages: request.stages, requested: NO_BASE_REQUESTED });
  if (inputs.outcome === "failed") {
    return inputs;
  }
  const { settings, records, checks } = inputs.value;
  const tree = request.stages.tree({ settings });
  return tree.outcome === "failed"
    ? tree
    : request.stages.projections({
        settings,
        answered: answeredFilesOf({ records: records.records }),
        checks,
        tree: tree.value.tree,
      });
};

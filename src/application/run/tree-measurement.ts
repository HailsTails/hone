import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import { NO_BASE_REQUESTED } from "../../domain/repository/base-request.ts";
import type { CheckedTree } from "../../domain/repository/checked-tree.ts";
import type { Result } from "../../domain/result.ts";
import type { NamedEngineRun } from "../ports/engine/engine-run.ts";
import {
  createVersionTwoInputs,
  measureEngines,
  type VersionTwoStages,
} from "./version-two-run.ts";

export const measureEnginesOverTree = async (request: {
  readonly stages: Pick<
    VersionTwoStages,
    "catalogue" | "settings" | "base" | "reads" | "records" | "engines"
  >;
  readonly tree: CheckedTree;
}): Promise<Result<readonly NamedEngineRun[], RunLoadFailure>> => {
  const inputs = createVersionTwoInputs({ stages: request.stages, requested: NO_BASE_REQUESTED });
  if (inputs.outcome === "failed") return inputs;
  const measured = await measureEngines({
    inputs: inputs.value,
    stages: {
      engines: request.stages.engines,
      tree: () => ({
        outcome: "ok",
        value: {
          tree: request.tree,
          nestedRepositories: [],
          unmatchedExcludes: [],
          unmatchedFixtures: [],
          fixtureFiles: [],
          vendoredFiles: [],
        },
      }),
    },
  });
  return measured.outcome === "failed" ? measured : { outcome: "ok", value: measured.value.runs };
};

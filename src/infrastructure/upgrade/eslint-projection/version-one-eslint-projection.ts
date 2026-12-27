import type {
  ProjectionSteps,
  ProjectionStepsOf,
  ProjectionStepsRequest,
} from "../../../application/ports/engine/projection-steps.ts";
import type { ProjectionRequest } from "../../../application/ports/upgrade/version-one-projection-port.ts";
import type {
  VersionOneProjectionFile,
  VersionOneProjectionInspection,
  VersionOneProjectionPort,
  VersionOneProjectionPortOf,
  VersionTwoImports,
} from "../../../application/ports/upgrade/version-one-projection-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../domain/gathered-outcomes.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import {
  mapFailureToFailures,
  type RunnerFailures,
} from "../../../domain/runner/runner-failure.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import {
  VERSION_ONE_PROJECTION_FILE_NAME,
  VERSION_ONE_SETTINGS_FILE_NAME,
} from "../../../domain/settings/upgrade/version-one-file-names.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { type SelectedClause, selectClause } from "./version-one-clause-selection.ts";
import { findVersionOneImports, mapVersionOneImportsToVersionTwo } from "./version-one-imports.ts";
import { mapRecordsToOffBlocks } from "./version-one-off-blocks.ts";

type Outcome<Value> = Result<Value, RunnerFailures>;

type SelectedProjection = {
  readonly selected: readonly SelectedClause[];
  readonly steps: ProjectionStepsRequest;
};

const selectProjection = (request: {
  readonly projection: ProjectionRequest;
  readonly projectionFile: RepoPath;
}): Outcome<SelectedProjection> => {
  const { projection } = request;
  const selected = gatheredOutcomes({
    outcomes: projection.clauses.map((clause) =>
      listedOutcome({ outcome: selectClause({ clause }) }),
    ),
  });
  return selected.outcome === "failed"
    ? mapFailureToFailures(selected)
    : {
        outcome: "ok",
        value: {
          selected: selected.value,
          steps: {
            repoRoot: projection.repoRoot,
            installRoot: projection.installRoot,
            declaredConfigRoots: projection.declaredConfigRoots,
            trackedPaths: projection.trackedPaths,
            settingsFile: VERSION_ONE_SETTINGS_FILE_NAME,
            projectionFile: request.projectionFile,
            rules: selected.value.map((entry) => entry.rule),
          },
        },
      };
};

const inspectProjection = async (request: {
  readonly projection: ProjectionRequest;
  readonly projectionFile: RepoPath;
  readonly steps: ProjectionSteps;
}): Promise<Outcome<VersionOneProjectionInspection>> => {
  const selected = selectProjection(request);
  if (selected.outcome === "failed") return selected;
  const files = await request.steps.readPlannedFiles(selected.value.steps);
  return files.outcome === "failed"
    ? files
    : {
        outcome: "ok",
        value: {
          files: files.value,
          clauseRuleIds: selected.value.selected.map(({ clause, ruleId }) => ({
            clause: clause.address,
            ruleId,
          })),
        },
      };
};

const prepareProjection = (request: {
  readonly projection: ProjectionRequest;
  readonly projectionFile: RepoPath;
  readonly steps: ProjectionSteps;
}): Promise<Outcome<readonly ProjectionWrite[]>> => {
  const selected = selectProjection(request);
  return selected.outcome === "failed"
    ? Promise.resolve(selected)
    : request.steps.write({
        ...selected.value.steps,
        offBlocks: mapRecordsToOffBlocks({
          records: request.projection.records,
          rules: selected.value.selected.map(({ clause, ruleId }) => ({
            address: clause.address,
            ruleId,
          })),
        }),
      });
};

const mapProjectionImportsToVersionTwo = async (request: {
  readonly projectionFile: VersionOneProjectionFile;
  readonly versionOneFile: RepoPath;
  readonly steps: ProjectionSteps;
}): Promise<Outcome<VersionTwoImports>> => {
  const { projection, file, text } = request.projectionFile;
  const imports = findVersionOneImports({ text });
  if (imports.length === 0) {
    return { outcome: "ok", value: { text, droppedNamespaces: [] } };
  }
  const selected = selectProjection({ projection, projectionFile: request.versionOneFile });
  if (selected.outcome === "failed") return selected;
  const plugins = await request.steps.readNamespacePlugins({
    ...selected.value.steps,
    file,
    requested: imports.map(({ namespace, importName }) => ({ namespace, importName })),
  });
  return plugins.outcome === "failed"
    ? plugins
    : mapFailureToFailures(
        mapVersionOneImportsToVersionTwo({ text, imports, plugins: plugins.value }),
      );
};

const createProjectionPort = (request: {
  readonly steps: ProjectionSteps;
  readonly projectionFile: RepoPath;
}): VersionOneProjectionPort => ({
  inspect: (projection) => inspectProjection({ ...request, projection }),
  prepare: (projection) => prepareProjection({ ...request, projection }),
  mapImportsToVersionTwo: (projectionFile) =>
    mapProjectionImportsToVersionTwo({
      steps: request.steps,
      versionOneFile: request.projectionFile,
      projectionFile,
    }),
});

export const mapProjectionStepsToVersionOnePort =
  (projectionStepsOf: ProjectionStepsOf): VersionOneProjectionPortOf =>
  (options) =>
    createProjectionPort({
      steps: projectionStepsOf(options),
      projectionFile: options.projectionFile,
    });

export const VERSION_ONE_PROJECTION_FILE = repoPathSchema.parse(VERSION_ONE_PROJECTION_FILE_NAME);

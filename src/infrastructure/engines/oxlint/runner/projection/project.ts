import type { NamedEngineRunRequest } from "../../../../../application/ports/engine/engine-run.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { ProjectedFile } from "../../../../../domain/runner/checks-run-report.ts";
import {
  mapJudgedToBindings,
  mapJudgedToFiles,
} from "../../../../../domain/runner/judged-binding.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { mapRuleToStrictness } from "../rule-strictness.ts";
import { readRule } from "../selected-rule.ts";
import { loadProjectionReader, type LoadProjectionReader } from "../toolchain/load-typed-oxlint.ts";
import { readTsconfigs, type Tsconfigs } from "../toolchain/typed-oxlint.ts";
import { createOxlintProjection, type ProjectionRule } from "./oxlint-projection.ts";
import { createProjectionScopes, type ConfiguredScope } from "./scopes.ts";

const path = createDefaultPathPort({});

export type PlannedProjection = ConfiguredScope &
  (
    | { readonly config: undefined }
    | { readonly config: RepoPath; readonly generated: ProjectedFile }
  );

export type ProjectionPlan = {
  readonly scopes: readonly PlannedProjection[];
  readonly rules: readonly ProjectionRule[];
  readonly entries: readonly ProjectedFile[];
};

export const createProjectionPlanner =
  (loadReader: LoadProjectionReader) =>
  async (request: NamedEngineRunRequest): Promise<Result<ProjectionPlan, RunnerFailure>> => {
    const rules = gatheredOutcomes({
      outcomes: mapJudgedToBindings(request).map((binding) =>
        listedOutcome({
          outcome: readProjectedRule({ binding }),
        }),
      ),
    });
    if (rules.outcome === "failed") return rules;
    const projectionScopes = createProjectionScopes({
      ...request,
      files: mapJudgedToFiles(request),
    });
    if (projectionScopes.outcome === "failed") return projectionScopes;
    const files = projectionScopes.value.flatMap((scope) =>
      scope.config === undefined ? [] : scope.files,
    );
    const coverage = await readCoverage({
      repoRoot: request.repoRoot,
      installRoot: request.installRoot,
      files,
      rules: rules.value,
      loadReader,
    });
    if (coverage.outcome === "failed") return coverage;
    const scopes = projectionScopes.value.map(({ unchecked, ...scope }): PlannedProjection => {
      if (scope.config === undefined) return { ...scope, config: undefined };
      const { file } = createOxlintProjection({
        path,
        tsconfigs: coverage.value,
        root: request.repoRoot,
        installRoot: request.installRoot,
        scope: { ...scope, unchecked },
        rules: rules.value,
        answers: request.answered,
        testFiles: request.testFiles,
        generated: request.generated,
      });
      return { ...scope, config: scope.config, generated: file };
    });
    const entries = scopes.flatMap((scope) =>
      scope.config === undefined ? [] : [scope.generated],
    );
    return { outcome: "ok", value: { scopes, entries, rules: rules.value } };
  };

const readCoverage = async ({
  repoRoot,
  installRoot,
  files,
  rules,
  loadReader,
}: {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly files: readonly RepoPath[];
  readonly rules: readonly ProjectionRule[];
  readonly loadReader: LoadProjectionReader;
}): Promise<Result<Tsconfigs, RunnerFailure>> => {
  if (files.length === 0 || !rules.some(({ rule }) => mapRuleToStrictness(rule.id).length > 0))
    return { outcome: "ok", value: new Map() };
  const reader = await loadReader(installRoot);
  return reader.outcome === "failed"
    ? reader
    : readTsconfigs({ repoRoot, files, readTsconfig: reader.value });
};

export const createProjectionPlan = createProjectionPlanner(loadProjectionReader);

export const readProjectedRule = (
  request: Parameters<typeof readRule>[0],
): Result<ProjectionRule, RunnerFailure> => {
  const rule = readRule(request);
  return rule.outcome === "failed"
    ? rule
    : { outcome: "ok", value: { binding: request.binding, rule: rule.value } };
};

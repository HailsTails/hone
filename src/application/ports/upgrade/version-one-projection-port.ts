import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import type { RunnerFailure } from "../../../domain/runner/runner-failure.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import type { ProjectionStepsOptions } from "../engine/projection-steps.ts";
import type { ProjectionRequest } from "../engine/runner-module.ts";

export type ClauseRuleId = {
  readonly clause: ClauseAddress;
  readonly ruleId: string;
};

export type VersionOneProjectionInspection = {
  readonly files: readonly RepoPath[];
  readonly clauseRuleIds: readonly ClauseRuleId[];
};

export type VersionOneProjectionFile = {
  readonly projection: ProjectionRequest;
  readonly file: RepoPath;
  readonly text: string;
};

export type VersionOneProjectionPort = {
  readonly inspect: (
    request: ProjectionRequest,
  ) => Promise<Result<VersionOneProjectionInspection, RunnerFailure>>;
  readonly prepare: (
    request: ProjectionRequest,
  ) => Promise<Result<readonly ProjectionWrite[], RunnerFailure>>;
  readonly mapImportsToVersionTwo: (
    request: VersionOneProjectionFile,
  ) => Promise<Result<string, RunnerFailure>>;
};

export type VersionOneProjectionPortOf = (
  options: ProjectionStepsOptions & { readonly projectionFile: RepoPath },
) => VersionOneProjectionPort;

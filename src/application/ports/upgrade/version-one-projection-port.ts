import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import type { RunnerFailures } from "../../../domain/runner/runner-failure.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import type { RunnerClause } from "../../../domain/settings/upgrade/selection/selection.ts";
import type { ProjectionStepsOptions } from "../engine/projection-steps.ts";

export type ClauseRuleId = {
  readonly clause: ClauseAddress;
  readonly ruleId: string;
};

export type VersionOneProjectionInspection = {
  readonly files: readonly RepoPath[];
  readonly clauseRuleIds: readonly ClauseRuleId[];
};

export type ProjectionRequest = {
  readonly repoRoot: AbsolutePath;
  readonly declaredConfigRoots: readonly RepoPath[];
  readonly installRoot: AbsolutePath;
  readonly trackedPaths: readonly RepoPath[];
  readonly clauses: readonly RunnerClause[];
  readonly records: readonly ExceptionRecord[];
};

export type VersionOneProjectionFile = {
  readonly projection: ProjectionRequest;
  readonly file: RepoPath;
  readonly text: string;
};

export type VersionTwoImports = {
  readonly text: string;
  readonly droppedNamespaces: readonly string[];
};

export type VersionOneProjectionPort = {
  readonly inspect: (
    request: ProjectionRequest,
  ) => Promise<Result<VersionOneProjectionInspection, RunnerFailures>>;
  readonly prepare: (
    request: ProjectionRequest,
  ) => Promise<Result<readonly ProjectionWrite[], RunnerFailures>>;
  readonly mapImportsToVersionTwo: (
    request: VersionOneProjectionFile,
  ) => Promise<Result<VersionTwoImports, RunnerFailures>>;
};

export type VersionOneProjectionPortOf = (
  options: ProjectionStepsOptions & { readonly projectionFile: RepoPath },
) => VersionOneProjectionPort;

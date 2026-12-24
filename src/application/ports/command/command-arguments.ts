import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { AssessingRun, ForfeitureAssessment } from "../../../domain/settings/assessment.ts";
import type { ReportOutput } from "../../../domain/settings/report-output.ts";
import type { AuthoriseIntent } from "../authorising.ts";

export type BaseOptions = {
  readonly baseRevision: string | undefined;
  readonly target: string | undefined;
};

export type CheckArguments<Output extends string> = BaseOptions & {
  readonly repo: string;
  readonly reportOutput: Output | undefined;
  readonly forfeiture: ForfeitureAssessment | undefined;
  readonly typedChecks: AssessingRun | undefined;
};

export type PruneDebtArguments = BaseOptions & {
  readonly repo: string;
  readonly forfeiture: ForfeitureAssessment | undefined;
};

export type ProjectArguments = {
  readonly repo: string;
};

export type SplitRecordsArguments = {
  readonly repo: string;
};

export type RecordDebtArguments = BaseOptions & {
  readonly repo: string;
  readonly leave: readonly RepoPath[];
};

export type UpgradeArguments = {
  readonly repo: string;
};

export type AuthoriseArguments = {
  readonly repo: string;
  readonly values: ReadonlyMap<string, readonly string[]>;
  readonly intent: AuthoriseIntent;
};

export type ExplainArguments = {
  readonly repo: string;
  readonly name: string;
  readonly printed: "lines" | "json";
};

export type CheckLocations = {
  readonly arguments: CheckArguments<ReportOutput>;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
};

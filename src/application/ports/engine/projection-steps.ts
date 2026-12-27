import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { CheckOptionBinding } from "../../../domain/rule-set/check-options.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import type { RunnerFailures } from "../../../domain/runner/runner-failure.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import type { SettingsFileName } from "../../../domain/settings/settings-file.ts";
import type { FileRemovalPort } from "../file-system/file-removal-port.ts";
import type { ProjectedFileTextPort } from "../file-system/file-text-port.ts";
import type { ModuleExtension } from "../host/module-extension.ts";
import type { ModuleLoaderPort } from "../host/module-loader-port.ts";
import type { PathPort } from "../host/path-port.ts";

export type ProjectionRuleInput = {
  readonly pieceRoot: string;
  readonly settings: unknown;
  readonly edition: Edition;
  readonly checkOptions: CheckOptionBinding["checkOptions"];
};

export type OffBlockScope =
  | { readonly kind: "files"; readonly files: readonly RepoPath[] }
  | { readonly kind: "every-file" };

export type OffBlock = {
  readonly category: string;
  readonly label: string;
  readonly ruleIds: readonly string[];
  readonly scope: OffBlockScope;
};

export type ProjectionStepsRequest = {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly declaredConfigRoots: readonly RepoPath[];
  readonly trackedPaths: readonly RepoPath[];
  readonly settingsFile: SettingsFileName;
  readonly projectionFile: RepoPath;
  readonly rules: readonly ProjectionRuleInput[];
};

export type NamespacePluginRequest = { readonly namespace: string; readonly importName: string };

export type NamespacePluginStatements = NamespacePluginRequest & {
  readonly imports: readonly string[];
  readonly plugin: string;
  readonly rules: readonly string[];
};

export type NamespacePluginsRequest = ProjectionStepsRequest & {
  readonly file: RepoPath;
  readonly requested: readonly NamespacePluginRequest[];
};

export type OffBlocksRequest = ProjectionStepsRequest & { readonly offBlocks: readonly OffBlock[] };

type Stepped<Value> = Promise<Result<Value, RunnerFailures>>;

export type ProjectionSteps = {
  readonly readPlannedFiles: (request: ProjectionStepsRequest) => Stepped<readonly RepoPath[]>;
  readonly write: (request: OffBlocksRequest) => Stepped<readonly ProjectionWrite[]>;
  readonly readNamespacePlugins: (
    request: NamespacePluginsRequest,
  ) => Stepped<readonly NamespacePluginStatements[]>;
};

export type ProjectionStepsPlatform = {
  readonly fileText: ProjectedFileTextPort;
  readonly fileRemoval: FileRemovalPort;
  readonly path: PathPort;
  readonly moduleExtension: ModuleExtension;
};

export type ProjectionStepsOptions = ProjectionStepsPlatform & {
  readonly installRoot: AbsolutePath;
  readonly modules: ModuleLoaderPort;
};

export type ProjectionStepsOf = (options: ProjectionStepsOptions) => ProjectionSteps;

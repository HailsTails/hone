import type { ProjectionKind } from "../../../../../application/ports/settings/settings-file-format.ts";
import type { StaticRepoPath } from "../../../../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath, NOT_A_REPO_PATH } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import {
  PROJECTION_FILE_NAME,
  VERSION_ONE_PROJECTION_FILE_NAME,
} from "../../../../../domain/settings/settings-file.ts";

export type MjsChecksProjectionOutputs = {
  readonly kind: "mjs";
  readonly configuration: RepoPath;
  readonly declaration: RepoPath;
  readonly checks: RepoPath;
  readonly checksDeclaration: RepoPath;
  readonly checksImport: string;
};

export type TsChecksProjectionOutputs = {
  readonly kind: "ts";
  readonly configuration: RepoPath;
  readonly checks: RepoPath;
  readonly checksImport: string;
};

export type ChecksProjectionOutputs = MjsChecksProjectionOutputs | TsChecksProjectionOutputs;

export type EslintProjectionFiles = {
  readonly checks: {
    readonly mjs: MjsChecksProjectionOutputs;
    readonly ts: TsChecksProjectionOutputs;
  };
  readonly versionOne: RepoPath;
};

const MJS_DECLARATION = "hone.eslint.d.mts";

const MJS_CHECKS = "hone.eslint.checks.mjs";

const MJS_CHECKS_DECLARATION = "hone.eslint.checks.d.mts";

const TS_CONFIGURATION = "hone.eslint.ts";

const TS_CHECKS = "hone.eslint.checks.ts";

const MJS_FILE_NAMES = [
  PROJECTION_FILE_NAME,
  MJS_DECLARATION,
  MJS_CHECKS,
  MJS_CHECKS_DECLARATION,
] as const;

const TS_FILE_NAMES = [TS_CONFIGURATION, TS_CHECKS] as const;

const TS_CHECKS_IMPORT = "hone.eslint.checks.js";

const createProjectionFile = <Text extends string>(
  text: StaticRepoPath<Text>,
): Result<RepoPath, RunnerFailure> => {
  const created = createRepoPath<Text>(text);
  return created.outcome === "ok"
    ? created
    : createToolFailure({ detail: `${text}: ${NOT_A_REPO_PATH}` });
};

const createMjsOutputs = (): Result<MjsChecksProjectionOutputs, RunnerFailure> => {
  const configuration = createProjectionFile(PROJECTION_FILE_NAME);
  if (configuration.outcome === "failed") return configuration;
  const declaration = createProjectionFile(MJS_DECLARATION);
  if (declaration.outcome === "failed") return declaration;
  const checks = createProjectionFile(MJS_CHECKS);
  if (checks.outcome === "failed") return checks;
  const checksDeclaration = createProjectionFile(MJS_CHECKS_DECLARATION);
  if (checksDeclaration.outcome === "failed") return checksDeclaration;
  return {
    outcome: "ok",
    value: {
      kind: "mjs",
      configuration: configuration.value,
      declaration: declaration.value,
      checks: checks.value,
      checksDeclaration: checksDeclaration.value,
      checksImport: MJS_CHECKS,
    },
  };
};

const createTsOutputs = (): Result<TsChecksProjectionOutputs, RunnerFailure> => {
  const configuration = createProjectionFile(TS_CONFIGURATION);
  if (configuration.outcome === "failed") return configuration;
  const checks = createProjectionFile(TS_CHECKS);
  if (checks.outcome === "failed") return checks;
  return {
    outcome: "ok",
    value: {
      kind: "ts",
      configuration: configuration.value,
      checks: checks.value,
      checksImport: TS_CHECKS_IMPORT,
    },
  };
};

export const createEslintProjectionFiles = (): Result<EslintProjectionFiles, RunnerFailure> => {
  const mjs = createMjsOutputs();
  if (mjs.outcome === "failed") return mjs;
  const ts = createTsOutputs();
  if (ts.outcome === "failed") return ts;
  const versionOne = createProjectionFile(VERSION_ONE_PROJECTION_FILE_NAME);
  if (versionOne.outcome === "failed") return versionOne;
  return {
    outcome: "ok",
    value: { checks: { mjs: mjs.value, ts: ts.value }, versionOne: versionOne.value },
  };
};

export const mapKindToChecksProjectionOutputs = (request: {
  readonly kind: ProjectionKind;
  readonly files: EslintProjectionFiles;
}): ChecksProjectionOutputs => request.files.checks[request.kind];

export const listChecksProjectionOutputs = (request: {
  readonly outputs: ChecksProjectionOutputs;
}): readonly RepoPath[] =>
  request.outputs.kind === "mjs"
    ? [
        request.outputs.configuration,
        request.outputs.declaration,
        request.outputs.checks,
        request.outputs.checksDeclaration,
      ]
    : [request.outputs.configuration, request.outputs.checks];

export const listChecksProjectionFileNames = (request: {
  readonly kind: ProjectionKind;
}): readonly string[] => (request.kind === "mjs" ? MJS_FILE_NAMES : TS_FILE_NAMES);

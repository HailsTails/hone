import type { ProjectionKind } from "../../../../../application/ports/settings/settings-file-format.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPathsRefusalDetail } from "../../../../../domain/repository/repo-paths-refusal.ts";
import { createRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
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

const PROJECTION_FILES = {
  configuration: PROJECTION_FILE_NAME,
  declaration: "hone.eslint.d.mts",
  checks: "hone.eslint.checks.mjs",
  checksDeclaration: "hone.eslint.checks.d.mts",
  tsConfiguration: "hone.eslint.ts",
  tsChecks: "hone.eslint.checks.ts",
  versionOne: VERSION_ONE_PROJECTION_FILE_NAME,
} as const;

const MJS_FILE_NAMES = [
  PROJECTION_FILES.configuration,
  PROJECTION_FILES.declaration,
  PROJECTION_FILES.checks,
  PROJECTION_FILES.checksDeclaration,
] as const;

const TS_FILE_NAMES = [PROJECTION_FILES.tsConfiguration, PROJECTION_FILES.tsChecks] as const;

const TS_CHECKS_IMPORT = "hone.eslint.checks.js";

export const createEslintProjectionFiles = (): Result<EslintProjectionFiles, RunnerFailure> => {
  const files = createRepoPaths(PROJECTION_FILES);
  if (files.outcome === "failed") {
    return createToolFailure({
      detail: createRepoPathsRefusalDetail({ invalidPaths: files.error }),
    });
  }
  return {
    outcome: "ok",
    value: {
      checks: {
        mjs: {
          kind: "mjs",
          configuration: files.value.configuration,
          declaration: files.value.declaration,
          checks: files.value.checks,
          checksDeclaration: files.value.checksDeclaration,
          checksImport: files.value.checks,
        },
        ts: {
          kind: "ts",
          configuration: files.value.tsConfiguration,
          checks: files.value.tsChecks,
          checksImport: TS_CHECKS_IMPORT,
        },
      },
      versionOne: files.value.versionOne,
    },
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

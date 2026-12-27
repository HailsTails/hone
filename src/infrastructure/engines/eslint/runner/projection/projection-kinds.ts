import type { ProjectionKind } from "../../../../../application/ports/settings/settings-file-format.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { PROJECTION_FILE_NAME } from "../../../../../domain/settings/settings-file.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";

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
};

const PROJECTION_FILES = {
  configuration: PROJECTION_FILE_NAME,
  declaration: "hone.eslint.d.mts",
  checks: "hone.eslint.checks.mjs",
  checksDeclaration: "hone.eslint.checks.d.mts",
  tsConfiguration: "hone.eslint.ts",
  tsChecks: "hone.eslint.checks.ts",
} as const;

const MJS_FILE_NAMES = [
  PROJECTION_FILES.configuration,
  PROJECTION_FILES.declaration,
  PROJECTION_FILES.checks,
  PROJECTION_FILES.checksDeclaration,
] as const;

const TS_FILE_NAMES = [PROJECTION_FILES.tsConfiguration, PROJECTION_FILES.tsChecks] as const;

const TS_CHECKS_IMPORT = "hone.eslint.checks.js";

export const createEslintProjectionFiles = (): EslintProjectionFiles => {
  const checks = repoPathSchema.parse(PROJECTION_FILES.checks);
  return {
    checks: {
      mjs: {
        kind: "mjs",
        configuration: repoPathSchema.parse(PROJECTION_FILES.configuration),
        declaration: repoPathSchema.parse(PROJECTION_FILES.declaration),
        checks,
        checksDeclaration: repoPathSchema.parse(PROJECTION_FILES.checksDeclaration),
        checksImport: checks,
      },
      ts: {
        kind: "ts",
        configuration: repoPathSchema.parse(PROJECTION_FILES.tsConfiguration),
        checks: repoPathSchema.parse(PROJECTION_FILES.tsChecks),
        checksImport: TS_CHECKS_IMPORT,
      },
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

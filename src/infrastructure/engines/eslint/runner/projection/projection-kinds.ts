import type { ProjectionKind } from "../../../../../application/ports/settings/settings-file-format.ts";
import type { StaticRepoPath } from "../../../../../domain/repository/repo-path-of.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createRepoPath, NOT_A_REPO_PATH } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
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

const MJS_FILE_NAMES = [
  PROJECTION_FILE_NAME,
  "hone.eslint.d.mts",
  "hone.eslint.checks.mjs",
  "hone.eslint.checks.d.mts",
] as const;

const TS_FILE_NAMES = ["hone.eslint.ts", "hone.eslint.checks.ts"] as const;

const MJS_CHECKS_IMPORT = "hone.eslint.checks.mjs";

const TS_CHECKS_IMPORT = "hone.eslint.checks.js";

const createProjectionFile = <Text extends string>(
  text: StaticRepoPath<Text>,
): Result<RepoPath, RunnerFailure> => {
  const created = createRepoPath<Text>(text);
  return created.outcome === "ok"
    ? created
    : createToolFailure({ detail: `${text}: ${NOT_A_REPO_PATH}` });
};

export const createEslintProjectionFiles = (): Result<EslintProjectionFiles, RunnerFailure> => {
  const mjs = everyOk({ entries: MJS_FILE_NAMES, resolve: createProjectionFile });
  if (mjs.outcome === "failed") return mjs;
  const ts = everyOk({ entries: TS_FILE_NAMES, resolve: createProjectionFile });
  if (ts.outcome === "failed") return ts;
  const versionOne = createProjectionFile(VERSION_ONE_PROJECTION_FILE_NAME);
  if (versionOne.outcome === "failed") return versionOne;
  const [configuration, declaration, checks, checksDeclaration] = mjs.value;
  const [tsConfiguration, tsChecks] = ts.value;
  return {
    outcome: "ok",
    value: {
      checks: {
        mjs: {
          kind: "mjs",
          configuration,
          declaration,
          checks,
          checksDeclaration,
          checksImport: MJS_CHECKS_IMPORT,
        },
        ts: {
          kind: "ts",
          configuration: tsConfiguration,
          checks: tsChecks,
          checksImport: TS_CHECKS_IMPORT,
        },
      },
      versionOne: versionOne.value,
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

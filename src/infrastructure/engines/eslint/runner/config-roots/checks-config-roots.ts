import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { EslintConfigLookup } from "../../../../../domain/settings/eslint-config-lookup.ts";
import { directoryOf, fileNameOf } from "./checks-paths.ts";
import { CONFIG_FILE_NAMES } from "./config-lookup.ts";

type ConfigFilesRequest = {
  readonly trackedPaths: readonly RepoPath[];
  readonly lookup: EslintConfigLookup;
};

const createConfigFiles = (request: ConfigFilesRequest): readonly RepoPath[] =>
  request.lookup === "nearest-to-file"
    ? request.trackedPaths.filter((path) => CONFIG_FILE_NAMES.includes(fileNameOf({ path })))
    : [];

export const createConfiguredDirectories = (request: ConfigFilesRequest): readonly string[] =>
  createConfigFiles(request).map((path) => directoryOf({ path }));

export const createPackageConfigFiles = (request: ConfigFilesRequest): readonly RepoPath[] =>
  createConfigFiles(request).filter((path) => directoryOf({ path }) !== "");

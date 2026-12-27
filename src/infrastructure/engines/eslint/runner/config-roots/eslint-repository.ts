import type { FileRemovalPort } from "../../../../../application/ports/file-system/file-removal-port.ts";
import type {
  FileTextPort,
  ProjectedFileTextPort,
} from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { EslintConfigLookup } from "../../../../../domain/settings/eslint-config-lookup.ts";
import { mapTextToJson } from "../../../../content-files/parsed-json.ts";
import {
  type ChecksRepository,
  createChecksRepository,
} from "../checks-runner/checks-repository.ts";
import { selectionLookupSchema } from "../native-exceptions/eslint-file-schemas.ts";
import {
  type ConfigLookup,
  type FolderConfiguration,
  folderConfigurationOf,
  createConfigLookup,
  readConfigLookup,
} from "./config-lookup.ts";

type SettingsLookupRequest = {
  readonly settingsFile: string;
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly trackedPaths: readonly RepoPath[];
};

const createDeclaredLookup = (request: SettingsLookupRequest): EslintConfigLookup | undefined => {
  const text = request.fileText.read({
    path: request.path.join({ segments: [request.repoRoot, request.settingsFile] }),
  });
  const json = text.outcome === "ok" ? mapTextToJson({ text: text.value }) : undefined;
  const parsed = json?.outcome === "ok" ? selectionLookupSchema.safeParse(json.value) : undefined;
  return parsed?.success ? parsed.data.eslintConfigLookup : undefined;
};

const readSettingsConfigLookup = (
  request: SettingsLookupRequest,
): Result<EslintConfigLookup, RunnerFailure> =>
  readConfigLookup({ ...request, declared: createDeclaredLookup(request) });

const readSettingsTeamConfigLookup = (
  request: SettingsLookupRequest,
): Result<ConfigLookup, RunnerFailure> => {
  const lookup = readSettingsConfigLookup(request);
  return lookup.outcome === "failed"
    ? lookup
    : createConfigLookup({ ...request, lookup: lookup.value });
};

export type TrackedPathsRequest = { readonly trackedPaths: readonly RepoPath[] };

export type EslintRepository = ChecksRepository & {
  readonly configLookup: (
    request: TrackedPathsRequest,
  ) => Result<EslintConfigLookup, RunnerFailure>;
  readonly teamConfigLookup: (request: TrackedPathsRequest) => Result<ConfigLookup, RunnerFailure>;
  readonly folderConfiguration: (request: { readonly folder: RepoPath }) => FolderConfiguration;
};

export const createEslintRepository = (request: {
  readonly settingsFile: string;
  readonly fileText: ProjectedFileTextPort;
  readonly fileRemoval: FileRemovalPort;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
}): EslintRepository => ({
  ...createChecksRepository(request),
  configLookup: ({ trackedPaths }) => readSettingsConfigLookup({ ...request, trackedPaths }),
  teamConfigLookup: ({ trackedPaths }) =>
    readSettingsTeamConfigLookup({ ...request, trackedPaths }),
  folderConfiguration: ({ folder }) => folderConfigurationOf({ ...request, folder }),
});

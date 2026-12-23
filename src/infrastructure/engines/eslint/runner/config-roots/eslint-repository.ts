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
  configLookupDeclaring,
  type FolderConfiguration,
  folderConfigurationOf,
  createConfigLookup,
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

const createSettingsConfigLookup = (request: SettingsLookupRequest): EslintConfigLookup =>
  configLookupDeclaring({ ...request, declared: createDeclaredLookup(request) });

const createSettingsTeamConfigLookup = (
  request: SettingsLookupRequest,
): Result<ConfigLookup, RunnerFailure> =>
  createConfigLookup({
    ...request,
    lookup: createSettingsConfigLookup(request),
  });

export type TrackedPathsRequest = { readonly trackedPaths: readonly RepoPath[] };

export type EslintRepository = ChecksRepository & {
  readonly configLookup: (request: TrackedPathsRequest) => EslintConfigLookup;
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
  configLookup: ({ trackedPaths }) => createSettingsConfigLookup({ ...request, trackedPaths }),
  teamConfigLookup: ({ trackedPaths }) =>
    createSettingsTeamConfigLookup({ ...request, trackedPaths }),
  folderConfiguration: ({ folder }) => folderConfigurationOf({ ...request, folder }),
});

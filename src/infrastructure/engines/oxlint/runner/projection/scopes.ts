import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import { typescriptFilesOf } from "../../../../../domain/repository/checked-tree.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";

export const OXLINT_PROJECTION = "hone.oxlint.json";

const CONFIG_FILENAMES = [
  ".oxlintrc.json",
  ".oxlintrc.jsonc",
  "oxlint.config.ts",
  "oxlint.config.mts",
];

export const createScopeFilePath = (
  directory: RepoPath | undefined,
  name: string,
): Result<RepoPath, RunnerFailure> => {
  const file = directory === undefined ? name : `${directory}/${name}`;
  const parsed = repoPathSchema.safeParse(file);
  return parsed.success
    ? { outcome: "ok", value: parsed.data }
    : createToolFailure({ detail: `Invalid Oxlint scope file path ${file}` });
};

const createScopeDirectory = (folder: string): Result<RepoPath | undefined, RunnerFailure> => {
  if (folder === "") return { outcome: "ok", value: undefined };
  const parsed = repoPathSchema.safeParse(folder);
  return parsed.success
    ? { outcome: "ok", value: parsed.data }
    : createToolFailure({ detail: `Invalid Oxlint scope folder ${folder}` });
};

export type ConfiguredScope = {
  readonly directory: RepoPath | undefined;
  readonly config: RepoPath | undefined;
  readonly file: RepoPath;
  readonly files: readonly RepoPath[];
};

export const createScopeFileName = (request: {
  readonly directory: RepoPath | undefined;
  readonly file: RepoPath;
}): string =>
  request.directory === undefined ? request.file : request.file.slice(request.directory.length + 1);

export type ProjectionScope = ConfiguredScope & { readonly unchecked: readonly RepoPath[] };

const createProjectionScope = (request: {
  readonly folder: string;
  readonly configs: readonly RepoPath[];
  readonly files: readonly RepoPath[];
  readonly unchecked: readonly RepoPath[];
}): Result<ProjectionScope, RunnerFailure> => {
  const [config, duplicate] = request.configs;
  if (duplicate !== undefined)
    return createToolFailure({
      detail: `More than one Oxlint config governs ${request.folder || "."}`,
    });
  const directory = createScopeDirectory(request.folder);
  if (directory.outcome === "failed") return directory;
  const file = createScopeFilePath(directory.value, OXLINT_PROJECTION);
  if (file.outcome === "failed") return file;
  return {
    outcome: "ok",
    value: {
      directory: directory.value,
      config,
      file: file.value,
      files: request.files,
      unchecked: request.unchecked,
    },
  };
};

export const createProjectionScopes = (request: {
  readonly trackedPaths: readonly RepoPath[];
  readonly files: readonly RepoPath[];
  readonly uncheckedPaths: readonly RepoPath[];
}): Result<readonly ProjectionScope[], RunnerFailure> => {
  const configs = request.trackedPaths.filter((file) =>
    CONFIG_FILENAMES.includes(file.slice(file.lastIndexOf("/") + 1)),
  );
  const configsByFolder = Map.groupBy(configs, (file) =>
    file.slice(0, Math.max(0, file.lastIndexOf("/"))),
  );
  const folders = [...configsByFolder.keys()].toSorted((left, right) => right.length - left.length);
  const mapFileToFolder = (file: RepoPath): string =>
    folders.find((folder) => folder === "" || file.startsWith(`${folder}/`)) ?? "";
  const filesByFolder = Map.groupBy(request.files, mapFileToFolder);
  const uncheckedByFolder = Map.groupBy(
    typescriptFilesOf({ tracked: request.uncheckedPaths }),
    mapFileToFolder,
  );
  const projectedFolders = request.trackedPaths.flatMap((file) =>
    file.slice(file.lastIndexOf("/") + 1) === OXLINT_PROJECTION
      ? [file.slice(0, Math.max(0, file.lastIndexOf("/")))]
      : [],
  );
  const scopes = new Set([...folders, ...filesByFolder.keys(), ...projectedFolders]);
  return gatheredOutcomes({
    outcomes: [...scopes].toSorted().map((folder) =>
      listedOutcome({
        outcome: createProjectionScope({
          folder,
          configs: configsByFolder.get(folder) ?? [],
          files: filesByFolder.get(folder) ?? [],
          unchecked: uncheckedByFolder.get(folder) ?? [],
        }),
      }),
    ),
  });
};

const createCandidatePaths = (file: RepoPath): readonly string[] => {
  const segments = file.split("/");
  return segments.flatMap((_, depth) => {
    const prefix = segments.slice(0, depth).join("/");
    return CONFIG_FILENAMES.map((name) => (prefix === "" ? name : `${prefix}/${name}`));
  });
};

export const findUntrackedConfig = (request: {
  readonly files: readonly RepoPath[];
  readonly trackedPaths: readonly RepoPath[];
  readonly exists: (file: string) => "present" | "absent";
}): string | undefined => {
  const tracked = new Set<string>(request.trackedPaths);
  const candidates = new Set(request.files.flatMap(createCandidatePaths));
  return [...candidates].find((file) => !tracked.has(file) && request.exists(file) === "present");
};

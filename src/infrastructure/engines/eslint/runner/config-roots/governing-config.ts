import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type {
  ConfigFileSearch,
  FolderConfigFiles,
  IgnoredState,
  QueryInstance,
} from "../eslint-port/config-reading.ts";
import type { EslintPort } from "../toolchain/eslint-instance.ts";

export type GoverningConfig = { readonly configFile: string; readonly folder: AbsolutePath };

export type IgnoreTarget = { readonly kind: "file" | "folder"; readonly path: RepoPath };

export type GoverningIgnore = "ignored" | "not-ignored" | "unanswered";

export type GoverningIgnoreQuestion = {
  readonly governing: GoverningConfig;
  readonly target: IgnoreTarget;
};

export type GoverningIgnores = (question: GoverningIgnoreQuestion) => Promise<GoverningIgnore>;

export type GoverningVerdict = "ignored-by-governing-config" | "not-ignored";

export type GoverningLookup = {
  readonly folderConfigFiles: FolderConfigFiles;
  readonly governingIgnoreOf: GoverningIgnores;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
};

type PlacedGoverningConfig = GoverningConfig & {
  readonly repositoryFolder: RepoPath | "repository-root";
};

const REPOSITORY_ROOT_FOLDER = ".";

const FOLDER_PROBE_NAME = "hone-folder-probe";

const askedPathOf = (request: { readonly target: IgnoreTarget }): string =>
  request.target.kind === "file"
    ? request.target.path
    : `${request.target.path}/${FOLDER_PROBE_NAME}`;

const governingIgnoreOf = (request: {
  readonly state: Result<IgnoredState, RunnerFailure>;
}): GoverningIgnore => {
  if (request.state.outcome === "failed") {
    return "unanswered";
  }
  return request.state.value === "ignored" ? "ignored" : "not-ignored";
};

export const governingConfigIgnores = (
  request: GoverningIgnoreQuestion & { readonly eslint: EslintPort },
): Promise<GoverningIgnore> =>
  request.eslint
    .ignoredByConfig({
      configFile: request.governing.configFile,
      cwd: request.governing.folder,
      path: askedPathOf({ target: request.target }),
    })
    .then((state) => governingIgnoreOf({ state }));

export const cachedGoverningIgnores = (request: {
  readonly eslint: EslintPort;
}): GoverningIgnores => {
  const answered = new Map<string, Promise<GoverningIgnore>>();
  return (question) => {
    const key = `${question.governing.configFile}\n${askedPathOf({ target: question.target })}`;
    const known = answered.get(key);
    if (known !== undefined) {
      return known;
    }
    const answer = governingConfigIgnores({ ...question, eslint: request.eslint });
    answered.set(key, answer);
    return answer;
  };
};

type RepositoryFolder = RepoPath | "repository-root" | "outside-repository";

const mapPathToRepositoryFolder = (request: { readonly folder: string }): RepositoryFolder => {
  if (request.folder === REPOSITORY_ROOT_FOLDER) {
    return "repository-root";
  }
  const parsed = repoPathSchema.safeParse(request.folder);
  return parsed.success ? parsed.data : "outside-repository";
};

const boundaryPlacement = (request: {
  readonly repositoryFolder: RepoPath | "repository-root";
  readonly boundary: RepoPath;
}): "above-boundary" | "not-above-boundary" =>
  request.repositoryFolder === "repository-root" ||
  request.boundary.startsWith(`${request.repositoryFolder}/`)
    ? "above-boundary"
    : "not-above-boundary";

const placedGoverningConfig = (request: {
  readonly lookup: GoverningLookup;
  readonly search: ConfigFileSearch;
  readonly boundary: RepoPath;
}): PlacedGoverningConfig | undefined => {
  if (request.search.kind !== "found") {
    return undefined;
  }
  const placed = request.lookup.path.relative({
    from: request.lookup.repoRoot,
    to: request.search.path,
  });
  if (placed.relation === "different-root") {
    return undefined;
  }
  const repositoryFolder = mapPathToRepositoryFolder({
    folder: request.lookup.path.repositoryDirectoryOf({ path: placed.path }),
  });
  const folder = request.lookup.path.resolve({
    path: request.lookup.path.directoryOf({ path: request.search.path }),
  });
  if (repositoryFolder === "outside-repository" || folder.outcome === "failed") {
    return undefined;
  }
  return boundaryPlacement({ repositoryFolder, boundary: request.boundary }) === "above-boundary"
    ? { configFile: request.search.path, folder: folder.value, repositoryFolder }
    : undefined;
};

const targetOf = (request: {
  readonly lookup: GoverningLookup;
  readonly governing: GoverningConfig;
  readonly kind: IgnoreTarget["kind"];
  readonly path: RepoPath;
}): IgnoreTarget | undefined => {
  const placed = request.lookup.path.relative({
    from: request.governing.folder,
    to: request.lookup.path.join({ segments: [request.lookup.repoRoot, request.path] }),
  });
  if (placed.relation === "different-root") {
    return undefined;
  }
  const parsed = repoPathSchema.safeParse(placed.path);
  return parsed.success ? { kind: request.kind, path: parsed.data } : undefined;
};

const readVerdictAbove = (request: {
  readonly lookup: GoverningLookup;
  readonly governing: PlacedGoverningConfig;
  readonly file: RepoPath;
}): Promise<GoverningVerdict> =>
  request.governing.repositoryFolder === "repository-root"
    ? Promise.resolve("not-ignored")
    : readGoverningVerdict({
        lookup: request.lookup,
        boundary: request.governing.repositoryFolder,
        file: request.file,
      });

const readFileVerdict = (request: {
  readonly lookup: GoverningLookup;
  readonly governing: PlacedGoverningConfig;
  readonly file: RepoPath;
}): Promise<GoverningVerdict> => {
  const target = targetOf({ ...request, kind: "file", path: request.file });
  if (target === undefined) {
    return Promise.resolve("not-ignored");
  }
  return request.lookup
    .governingIgnoreOf({
      governing: { configFile: request.governing.configFile, folder: request.governing.folder },
      target,
    })
    .then((answer): GoverningVerdict =>
      answer === "ignored" ? "ignored-by-governing-config" : "not-ignored",
    );
};

const readBoundaryVerdict = (request: {
  readonly lookup: GoverningLookup;
  readonly governing: PlacedGoverningConfig;
  readonly boundary: RepoPath;
  readonly file: RepoPath;
}): Promise<GoverningVerdict> => {
  const target = targetOf({ ...request, kind: "folder", path: request.boundary });
  if (target === undefined) {
    return Promise.resolve("not-ignored");
  }
  return request.lookup
    .governingIgnoreOf({
      governing: { configFile: request.governing.configFile, folder: request.governing.folder },
      target,
    })
    .then((answer): Promise<GoverningVerdict> =>
      answer === "ignored" ? readFileVerdict(request) : readVerdictAbove(request),
    );
};

const readGoverningVerdict = (request: {
  readonly lookup: GoverningLookup;
  readonly boundary: RepoPath;
  readonly file: RepoPath;
}): Promise<GoverningVerdict> => {
  const search = request.lookup.folderConfigFiles.get(request.boundary);
  if (search === undefined) return Promise.resolve("not-ignored");
  const governing = placedGoverningConfig({
    lookup: request.lookup,
    search,
    boundary: request.boundary,
  });
  return governing === undefined
    ? Promise.resolve("not-ignored")
    : readBoundaryVerdict({ ...request, governing });
};

type RepositoryPlace = Pick<GoverningLookup, "path" | "repoRoot">;

const mapConfigToFolder = (
  request: RepositoryPlace & { readonly brokenConfig: string },
): RepositoryFolder => {
  const placed = request.path.relative({ from: request.repoRoot, to: request.brokenConfig });
  return placed.relation === "different-root"
    ? "outside-repository"
    : mapPathToRepositoryFolder({
        folder: request.path.repositoryDirectoryOf({ path: placed.path }),
      });
};

const listEnclosingFolders = (
  request: Pick<RepositoryPlace, "path"> & {
    readonly folder: RepositoryFolder;
  },
): readonly RepoPath[] => {
  const { folder, path } = request;
  if (folder === "repository-root" || folder === "outside-repository") return [];
  const above = mapPathToRepositoryFolder({ folder: path.repositoryDirectoryOf({ path: folder }) });
  return [folder, ...listEnclosingFolders({ path, folder: above })];
};

export const readConfigFilesAbove = (
  request: RepositoryPlace & {
    readonly query: Pick<QueryInstance, "readConfigFiles">;
    readonly brokenConfigs: readonly string[];
  },
): Promise<FolderConfigFiles> => {
  const folders = new Set(
    request.brokenConfigs.flatMap((brokenConfig) =>
      listEnclosingFolders({
        path: request.path,
        folder: mapConfigToFolder({ ...request, brokenConfig }),
      }),
    ),
  );
  return folders.size === 0
    ? Promise.resolve(new Map())
    : request.query.readConfigFiles({ folders: [...folders] });
};

export const readBrokenConfigVerdict = (request: {
  readonly lookup: GoverningLookup;
  readonly brokenConfig: string;
  readonly file: RepoPath;
}): Promise<GoverningVerdict> => {
  const boundary = mapConfigToFolder({ ...request.lookup, brokenConfig: request.brokenConfig });
  return boundary === "repository-root" || boundary === "outside-repository"
    ? Promise.resolve("not-ignored")
    : readGoverningVerdict({ lookup: request.lookup, boundary, file: request.file });
};

import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { createSlashedPath } from "./slashed-path.ts";
import type { ReadTsconfig, Tsconfig } from "./typescript-compiler.ts";

const CONFIGS = ["tsconfig.json", "jsconfig.json"] as const;

const listAncestorConfigs = (file: RepoPath): readonly RepoPath[] => {
  const folders = file.split("/").slice(0, -1);
  return Array.from({ length: folders.length + 1 }, (_, depth) => folders.slice(0, depth))
    .toReversed()
    .flatMap((ancestor) => CONFIGS.map((config) => [...ancestor, config].join("/")))
    .map((config) => repoPathSchema.parse(config));
};

type CoverageRequest = {
  readonly slashedRoot: string;
  readonly readTsconfig: ReadTsconfig;
};

type ReadRepositoryTsconfig = (config: RepoPath) => Tsconfig | undefined;

const createCachedReader = (request: CoverageRequest): ReadRepositoryTsconfig => {
  const known = new Map<RepoPath, Tsconfig | undefined>();
  return (config) => {
    if (known.has(config)) return known.get(config);
    const tsconfig = request.readTsconfig({ path: `${request.slashedRoot}/${config}` });
    known.set(config, tsconfig);
    return tsconfig;
  };
};

const listReachedConfigs = (request: {
  readonly slashedRoot: string;
  readonly read: ReadRepositoryTsconfig;
  readonly config: RepoPath;
}): readonly RepoPath[] => {
  const inside = `${request.slashedRoot}/`;
  const reached = new Set([request.config]);
  reached.forEach((config) =>
    request
      .read(config)
      ?.references.filter((reference) => reference.startsWith(inside))
      .forEach((reference) => reached.add(repoPathSchema.parse(reference.slice(inside.length)))),
  );
  return [...reached];
};

export type CoveringTsconfig = Pick<Tsconfig, "optionsOff"> & { readonly file: RepoPath };

export const mapFilesToTsconfigs = (request: {
  readonly repoRoot: AbsolutePath;
  readonly readTsconfig: ReadTsconfig;
  readonly files: readonly RepoPath[];
}): ReadonlyMap<RepoPath, CoveringTsconfig> => {
  const slashedRoot = createSlashedPath([request.repoRoot]);
  const read = createCachedReader({ slashedRoot, readTsconfig: request.readTsconfig });
  const reached = new Map<RepoPath, readonly RepoPath[]>();
  const readReached = (config: RepoPath): readonly RepoPath[] => {
    const known = reached.get(config);
    if (known !== undefined) return known;
    const configs = listReachedConfigs({ slashedRoot, read, config });
    reached.set(config, configs);
    return configs;
  };
  return new Map(
    request.files.flatMap((file) => {
      const covering = listAncestorConfigs(file)
        .flatMap(readReached)
        .map((config) => ({ config, tsconfig: read(config) }))
        .find(({ tsconfig }) => tsconfig?.files.has(`${slashedRoot}/${file}`) === true);
      return covering?.tsconfig === undefined
        ? []
        : [[file, { file: covering.config, optionsOff: covering.tsconfig.optionsOff }]];
    }),
  );
};

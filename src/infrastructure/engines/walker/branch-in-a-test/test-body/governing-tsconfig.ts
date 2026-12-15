import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createConfigReach } from "../../runner/pieces/config-reach.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import type { WalkerDisk } from "../../runner/pieces/walker-piece.ts";
import type { ConfigReference } from "../../runner/toolchain/config-references.ts";
import {
  createTsconfigReader,
  type TsconfigListing,
  type TsconfigReader,
} from "../../runner/toolchain/typescript-config.ts";
import type { CompilerOptions, SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";

export type ParsedTsconfig = {
  readonly options: CompilerOptions;
  readonly fileNames: ReadonlySet<string>;
  readonly references: readonly ConfigReference[];
};

export type ReadParsedTsconfig = (request: { readonly config: RepoPath }) => ParsedTsconfig;

export type ReadGoverningTsconfig = (request: { readonly file: RepoPath }) => RepoPath | undefined;

const TSCONFIG = /(?:^|\/)tsconfig\.json$/;

export type TsconfigSettings = Pick<ParsedTsconfig, "options" | "references">;

export type ReadTsconfigSettings = (request: { readonly config: RepoPath }) => TsconfigSettings;

const createCachedTsconfigReader = (request: {
  readonly reader: TsconfigReader;
  readonly listing: TsconfigListing;
}): ReadParsedTsconfig => {
  const { reader, listing } = request;
  const parsedConfigs = new Map<RepoPath, ParsedTsconfig>();
  return ({ config }) => {
    const known = parsedConfigs.get(config);
    if (known !== undefined) return known;
    const { options, fileNames, references } = reader.readTsconfig({ config, listing });
    const read: ParsedTsconfig = { options, fileNames: new Set(fileNames), references };
    parsedConfigs.set(config, read);
    return read;
  };
};

export type TsconfigReaders = {
  readonly readParsedTsconfig: ReadParsedTsconfig;
  readonly readTsconfigSettings: ReadTsconfigSettings;
};

export const createTsconfigReaders = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly disk: WalkerDisk;
}): TsconfigReaders => {
  const reader = createTsconfigReader(request);
  return {
    readParsedTsconfig: createCachedTsconfigReader({ reader, listing: "disk" }),
    readTsconfigSettings: createCachedTsconfigReader({ reader, listing: "none" }),
  };
};

export const mapFilesToTsconfigs = (request: {
  readonly files: readonly RepoPath[];
}): readonly RepoPath[] =>
  request.files.filter(
    (file) => TSCONFIG.test(file) && mapFileToFolderScope({ file }) === "authored",
  );

const mapFileToNearestTsconfig = (request: {
  readonly file: RepoPath;
  readonly configs: ReadonlyMap<string, RepoPath>;
}): RepoPath | undefined => {
  const folders = request.file.split("/").slice(0, -1);
  const nearest = folders
    .map((_, depth) => [...folders.slice(0, folders.length - depth), "tsconfig.json"].join("/"))
    .concat("tsconfig.json")
    .find((candidate) => request.configs.has(candidate));
  return nearest === undefined ? undefined : request.configs.get(nearest);
};

export const createGoverningTsconfigReader = (request: {
  readonly files: readonly RepoPath[];
  readonly root: string;
  readonly readParsedTsconfig: ReadParsedTsconfig;
}): ReadGoverningTsconfig => {
  const { files, root, readParsedTsconfig } = request;
  const configs = new Map(
    mapFilesToTsconfigs({ files }).map((file): [string, RepoPath] => [file, file]),
  );
  const mapConfigToHolding = (held: {
    readonly config: RepoPath;
    readonly file: RepoPath;
  }): "holds" | "does-not-hold" =>
    readParsedTsconfig({ config: held.config }).fileNames.has(`${root}/${held.file}`)
      ? "holds"
      : "does-not-hold";
  const reachedConfigs = new Map<RepoPath, readonly RepoPath[]>();
  const readReachedConfigs = ({ config }: { readonly config: RepoPath }): readonly RepoPath[] => {
    const known = reachedConfigs.get(config);
    if (known !== undefined) return known;
    const { rootsReaching } = createConfigReach({
      roots: [config],
      checked: files,
      readReferences: ({ file: referencing }) =>
        readParsedTsconfig({ config: referencing }).references,
    });
    const reached = [...rootsReaching.keys()];
    reachedConfigs.set(config, reached);
    return reached;
  };
  const governing = new Map<RepoPath, RepoPath | undefined>();
  const findGoverning = ({ file }: { readonly file: RepoPath }): RepoPath | undefined => {
    const nearest = mapFileToNearestTsconfig({ file, configs });
    if (nearest === undefined || mapConfigToHolding({ config: nearest, file }) === "holds")
      return nearest;
    const referenced = readReachedConfigs({ config: nearest }).find(
      (config) => mapConfigToHolding({ config, file }) === "holds",
    );
    return referenced ?? nearest;
  };
  return ({ file }) => {
    if (governing.has(file)) return governing.get(file);
    const found = findGoverning({ file });
    governing.set(file, found);
    return found;
  };
};

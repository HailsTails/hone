import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type { WalkerDisk } from "../pieces/walker-piece.ts";
import {
  type ConfigReference,
  mapProjectReferencesToConfigReferences,
} from "./config-references.ts";
import type {
  CompilerOptions,
  Diagnostic,
  SyntaxApi,
  TsConfigSourceFile,
} from "./typescript-parse.ts";
import {
  mapWalkerDiskToTypeScriptHost,
  type TypeScriptHost,
} from "./walker-disk-typescript-host.ts";

export type TsconfigListing = "disk" | "none" | "recorded";

export type Tsconfig = {
  readonly options: CompilerOptions;
  readonly fileNames: readonly string[];
  readonly wildcardFolders: readonly string[];
  readonly listedIncludes: readonly string[];
  readonly errors: readonly Diagnostic[];
  readonly bases: readonly string[];
  readonly references: readonly ConfigReference[];
};

export type TsconfigReader = {
  readonly readTsconfig: (request: {
    readonly config: RepoPath;
    readonly listing: TsconfigListing;
  }) => Tsconfig;
  readonly readTsconfigJson: (request: { readonly path: string }) => unknown;
};

export type ModuleResolution =
  | { readonly kind: "repository"; readonly file: RepoPath }
  | { readonly kind: "outside" };

const OUTSIDE: ModuleResolution = { kind: "outside" };

const NODE_MODULES_FOLDER = "/node_modules/";

type ListingHost = {
  readonly host: TypeScriptHost;
  readonly listedIncludes: readonly string[];
};

const createListingHost = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly host: TypeScriptHost;
  readonly listing: TsconfigListing;
}): ListingHost => {
  const { syntaxApi, host, listing } = request;
  if (listing === "disk")
    return { host: { ...host, readDirectory: syntaxApi.sys.readDirectory }, listedIncludes: [] };
  if (listing === "none") return { host, listedIncludes: [] };
  const listed: string[] = [];
  return {
    host: {
      ...host,
      readDirectory: (...listingRequest: Parameters<TypeScriptHost["readDirectory"]>) => {
        const [, , , includes] = listingRequest;
        listed.push(...includes);
        return [];
      },
    },
    listedIncludes: listed,
  };
};

export const createTsconfigReader = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly disk: WalkerDisk;
}): TsconfigReader => {
  const { syntaxApi, disk } = request;
  const host = mapWalkerDiskToTypeScriptHost(request);
  const sources = new Map<RepoPath, TsConfigSourceFile>();
  const readSource = (config: RepoPath): TsConfigSourceFile => {
    const known = sources.get(config);
    if (known !== undefined) return known;
    const source = syntaxApi.readJsonConfigFile(`${disk.root}/${config}`, host.readFile);
    sources.set(config, source);
    return source;
  };
  return {
    readTsconfig: ({ config, listing }) => {
      const listingHost = createListingHost({ syntaxApi, host, listing });
      const path = `${disk.root}/${config}`;
      const source = readSource(config);
      const parsed = syntaxApi.parseJsonSourceFileConfigFileContent(
        source,
        listingHost.host,
        path.slice(0, path.lastIndexOf("/")),
        undefined,
        path,
      );
      return {
        options: parsed.options,
        fileNames: parsed.fileNames,
        wildcardFolders: Object.keys(parsed.wildcardDirectories ?? {}),
        listedIncludes: listingHost.listedIncludes,
        errors: parsed.errors,
        bases: source.extendedSourceFiles ?? [],
        references: mapProjectReferencesToConfigReferences({
          syntaxApi,
          disk,
          references: parsed.projectReferences ?? [],
        }),
      };
    },
    readTsconfigJson: ({ path }) => {
      const read: { readonly config?: unknown } = syntaxApi.readConfigFile(path, host.readFile);
      return read.config;
    },
  };
};

export const resolveOwnModule = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly disk: WalkerDisk;
  readonly specifier: string;
  readonly from: RepoPath;
  readonly options: CompilerOptions;
}): ModuleResolution => {
  const { syntaxApi, disk } = request;
  const { resolvedModule } = syntaxApi.resolveModuleName(
    request.specifier,
    `${disk.root}/${request.from}`,
    request.options,
    mapWalkerDiskToTypeScriptHost(request),
  );
  if (resolvedModule === undefined) return OUTSIDE;
  const path = resolvedModule.resolvedFileName;
  if (!path.startsWith(`${disk.root}/`) || path.includes(NODE_MODULES_FOLDER)) return OUTSIDE;
  const file = repoPathSchema.safeParse(path.slice(disk.root.length + 1));
  return file.success ? { kind: "repository", file: file.data } : OUTSIDE;
};

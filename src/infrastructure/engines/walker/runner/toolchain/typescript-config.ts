import type { ResolvedModule } from "../../../../../domain/repository/import-target.ts";
import { mapPathToForwardSlashes } from "../../../../../domain/repository/path-separator.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { readStrictFamilyOption } from "../../../protocol/toolchain/strict-family.ts";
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

type StrictFamily = Readonly<Record<"strict" | "useUnknownInCatchVariables", "on" | "off">>;

export type Tsconfig = {
  readonly options: CompilerOptions;
  readonly strictFamily: StrictFamily;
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

const readStrictFamily = (request: {
  readonly compiler: SyntaxApi;
  readonly options: CompilerOptions;
}): StrictFamily => ({
  strict: readStrictFamilyOption({ ...request, option: "strict" }),
  useUnknownInCatchVariables: readStrictFamilyOption({
    ...request,
    option: "useUnknownInCatchVariables",
  }),
});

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
        strictFamily: readStrictFamily({ compiler: syntaxApi, options: parsed.options }),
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

export type ModuleUsage = "import" | "require" | "file";

type ResolutionMode = ReturnType<SyntaxApi["getImpliedNodeFormatForFile"]>;

type ModuleRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly disk: WalkerDisk;
  readonly specifier: string;
  readonly from: RepoPath;
  readonly options: CompilerOptions;
};

const mapUsageToMode = (
  request: ModuleRequest & { readonly usage: ModuleUsage; readonly host: TypeScriptHost },
): ResolutionMode => {
  const { syntaxApi } = request;
  if (request.usage === "import") return syntaxApi.ModuleKind.ESNext;
  if (request.usage === "require") return syntaxApi.ModuleKind.CommonJS;
  return syntaxApi.getImpliedNodeFormatForFile(
    `${request.disk.root}/${request.from}`,
    undefined,
    request.host,
    request.options,
  );
};

const resolveModulePath = (
  request: ModuleRequest & { readonly host: TypeScriptHost; readonly mode: ResolutionMode },
): string | undefined =>
  request.syntaxApi.resolveModuleName(
    request.specifier,
    `${request.disk.root}/${request.from}`,
    request.options,
    request.host,
    undefined,
    undefined,
    request.mode,
  ).resolvedModule?.resolvedFileName;

const mapPathToResolvedModule = (request: {
  readonly root: string;
  readonly path: string | undefined;
}): ResolvedModule => {
  if (request.path === undefined) return { resolved: "none" };
  if (!request.path.startsWith(`${request.root}/`)) return { resolved: "outside" };
  const file = repoPathSchema.safeParse(request.path.slice(request.root.length + 1));
  return file.success ? { resolved: "file", file: file.data } : { resolved: "outside" };
};

export const readResolvedModule = (
  request: ModuleRequest & { readonly usage: ModuleUsage },
): ResolvedModule => {
  const { disk } = request;
  const host = mapWalkerDiskToTypeScriptHost(request);
  const mode = mapUsageToMode({ ...request, host });
  const path = resolveModulePath({ ...request, host, mode });
  return mapPathToResolvedModule({
    root: mapPathToForwardSlashes(disk.readRealPath({ path: disk.root })),
    path: path === undefined ? undefined : mapPathToForwardSlashes(disk.readRealPath({ path })),
  });
};

export const readModuleFile = (request: ModuleRequest): RepoPath | undefined => {
  const resolved = mapPathToResolvedModule({
    root: request.disk.root,
    path: resolveModulePath({
      ...request,
      host: mapWalkerDiskToTypeScriptHost(request),
      mode: undefined,
    }),
  });
  return resolved.resolved === "file" ? resolved.file : undefined;
};

import type typescript from "typescript";

import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createDefaultJsoncParsePort } from "../../../../content-files/jsonc-parse.ts";
import { PACKAGE_MANIFEST } from "../../runner/pieces/dependency-files.ts";
import { folderScope } from "../../runner/pieces/source-scope.ts";
import type { WalkerDisk, WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";

export type ModuleOrigin = "own" | "outside";

export type ReadModuleOrigin = (request: { readonly specifier: string }) => ModuleOrigin;

export type ModuleOriginReader = (request: {
  readonly file: RepoPath;
  readonly specifier: string;
}) => ModuleOrigin;

type AliasOptions = typescript.CompilerOptions | "no-aliases";

const TSCONFIG = /(?:^|\/)tsconfig\.json$/;

const NODE_MODULES_FOLDER = "/node_modules/";

const jsonc = createDefaultJsoncParsePort({ trailingCommas: "refused" });

const readPackageName = (request: {
  readonly repository: WalkerRepository;
  readonly file: string;
}): string | undefined => {
  const { disk } = request.repository;
  const text = disk.textAt({ path: `${disk.root}/${request.file}` });
  if (text.outcome !== "ok") return undefined;
  const parsed = jsonc.parse({ source: text.value });
  if (parsed.outcome !== "ok") return undefined;
  const manifest = parsed.value;
  return typeof manifest === "object" &&
    manifest !== null &&
    "name" in manifest &&
    typeof manifest.name === "string"
    ? manifest.name
    : undefined;
};

const readOwnPackageNames = (request: {
  readonly repository: WalkerRepository;
}): readonly string[] =>
  request.repository.files.flatMap((file) => {
    if (!PACKAGE_MANIFEST.test(file) || folderScope({ file }) === "generated") return [];
    const name = readPackageName({ repository: request.repository, file });
    return name === undefined ? [] : [name];
  });

const mapFileToGoverningConfig = (request: {
  readonly file: RepoPath;
  readonly configs: ReadonlySet<string>;
}): string | undefined => {
  const folders = request.file.split("/").slice(0, -1);
  return folders
    .map((_, depth) => [...folders.slice(0, folders.length - depth), "tsconfig.json"].join("/"))
    .concat("tsconfig.json")
    .find((config) => request.configs.has(config));
};

const createHost = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly disk: WalkerDisk;
  readonly root: string;
}): typescript.ParseConfigHost & typescript.ModuleResolutionHost => ({
  useCaseSensitiveFileNames: request.syntaxApi.sys.useCaseSensitiveFileNames,
  fileExists: (path) => request.disk.kindAt({ path }) === "file",
  directoryExists: (path) => request.disk.kindAt({ path }) === "directory",
  readFile: (path) => {
    const text = request.disk.textAt({ path });
    return text.outcome === "ok" ? text.value : undefined;
  },
  readDirectory: () => [],
  getCurrentDirectory: () => request.root,
});

const readAliasOptions = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly host: typescript.ParseConfigHost;
  readonly path: string;
}): AliasOptions => {
  const { syntaxApi, host, path } = request;
  const source = syntaxApi.readJsonConfigFile(path, host.readFile);
  const { options } = syntaxApi.parseJsonSourceFileConfigFileContent(
    source,
    host,
    path.slice(0, path.lastIndexOf("/")),
    undefined,
    path,
  );
  return options.paths === undefined && options.baseUrl === undefined ? "no-aliases" : options;
};

const mapResolutionToOrigin = (request: {
  readonly resolved: typescript.ResolvedModuleFull | undefined;
  readonly root: string;
}): ModuleOrigin => {
  const { resolved, root } = request;
  if (resolved === undefined || resolved.isExternalLibraryImport === true) return "outside";
  const path = resolved.resolvedFileName;
  return path.startsWith(`${root}/`) && !path.includes(NODE_MODULES_FOLDER) ? "own" : "outside";
};

export const createModuleOriginReader = (request: {
  readonly repository: WalkerRepository;
  readonly syntaxApi: SyntaxApi;
}): ModuleOriginReader => {
  const { repository, syntaxApi } = request;
  const root = repository.disk.root.split("\\").join("/");
  const host = createHost({ syntaxApi, disk: repository.disk, root });
  const ownPackageNames = readOwnPackageNames({ repository });
  const configs = new Set<string>(
    repository.files.filter((file) => TSCONFIG.test(file) && folderScope({ file }) === "authored"),
  );
  const aliasOptions = new Map<string, AliasOptions>();
  const aliasOrigins = new Map<string, ModuleOrigin>();

  const readConfigAliasOptions = ({ config }: { readonly config: string }): AliasOptions => {
    const known = aliasOptions.get(config);
    if (known !== undefined) return known;
    const options = readAliasOptions({ syntaxApi, host, path: `${root}/${config}` });
    aliasOptions.set(config, options);
    return options;
  };

  const readAliasOrigin = ({
    file,
    specifier,
  }: {
    readonly file: RepoPath;
    readonly specifier: string;
  }): ModuleOrigin => {
    const config = mapFileToGoverningConfig({ file, configs });
    if (config === undefined) return "outside";
    const options = readConfigAliasOptions({ config });
    if (options === "no-aliases") return "outside";
    const key = `${config}\n${specifier}`;
    const known = aliasOrigins.get(key);
    if (known !== undefined) return known;
    const { resolvedModule } = syntaxApi.resolveModuleName(
      specifier,
      `${root}/${file}`,
      options,
      host,
    );
    const origin = mapResolutionToOrigin({ resolved: resolvedModule, root });
    aliasOrigins.set(key, origin);
    return origin;
  };

  return ({ file, specifier }) => {
    if (specifier.startsWith(".") || specifier.startsWith("#")) return "own";
    const ownPackage = ownPackageNames.some(
      (name) => specifier === name || specifier.startsWith(`${name}/`),
    );
    return ownPackage ? "own" : readAliasOrigin({ file, specifier });
  };
};

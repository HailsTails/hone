import type typescript from "typescript";

import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createDefaultJsoncParsePort } from "../../../../content-files/jsonc-parse.ts";
import { createConfigReach } from "../../runner/pieces/config-reach.ts";
import { PACKAGE_MANIFEST } from "../../runner/pieces/dependency-files.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import { mapWalkerDiskToTypeScriptHost } from "../../runner/pieces/walker-disk-typescript-host.ts";
import type { WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";
import {
  createGoverningTsconfigReader,
  createTsconfigReaders,
  mapFilesToTsconfigs,
  type ReadTsconfigSettings,
} from "./governing-tsconfig.ts";

export type ModuleOrigin = "own" | "outside";

export type ReadModuleOrigin = (request: { readonly specifier: string }) => ModuleOrigin;

export type ReadModuleOriginInRepository = (request: {
  readonly file: RepoPath;
  readonly specifier: string;
}) => ModuleOrigin;

const NODE_MODULES_FOLDER = "/node_modules/";

const jsonc = createDefaultJsoncParsePort({ trailingCommas: "refused" });

const readPackageName = (request: {
  readonly repository: WalkerRepository;
  readonly file: string;
}): string | undefined => {
  const { disk } = request.repository;
  const text = disk.readText({ path: `${disk.root}/${request.file}` });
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
    if (!PACKAGE_MANIFEST.test(file) || mapFileToFolderScope({ file }) === "generated") return [];
    const name = readPackageName({ repository: request.repository, file });
    return name === undefined ? [] : [name];
  });

const mapResolutionToOrigin = (request: {
  readonly resolved: typescript.ResolvedModuleFull | undefined;
  readonly root: string;
}): ModuleOrigin => {
  const { resolved, root } = request;
  if (resolved === undefined || resolved.isExternalLibraryImport === true) return "outside";
  const path = resolved.resolvedFileName;
  return path.startsWith(`${root}/`) && !path.includes(NODE_MODULES_FOLDER) ? "own" : "outside";
};

type AliasDeclaration = "declared" | "none";

const readAliasDeclaration = (request: {
  readonly files: readonly RepoPath[];
  readonly readTsconfigSettings: ReadTsconfigSettings;
}): AliasDeclaration => {
  const { files, readTsconfigSettings } = request;
  const tsconfigs = mapFilesToTsconfigs({ files });
  const { rootsReaching } = createConfigReach({
    roots: tsconfigs,
    checked: files,
    readReferences: ({ file }) => readTsconfigSettings({ config: file }).references,
  });
  const declares = [...tsconfigs, ...rootsReaching.keys()].some((config) => {
    const { options } = readTsconfigSettings({ config });
    return options.paths !== undefined || options.baseUrl !== undefined;
  });
  return declares ? "declared" : "none";
};

export const createModuleOriginReader = (request: {
  readonly repository: WalkerRepository;
  readonly syntaxApi: SyntaxApi;
}): ReadModuleOriginInRepository => {
  const { repository, syntaxApi } = request;
  const { disk } = repository;
  const host = mapWalkerDiskToTypeScriptHost({ syntaxApi, disk });
  const ownPackageNames = readOwnPackageNames({ repository });
  const { readParsedTsconfig, readTsconfigSettings } = createTsconfigReaders({ syntaxApi, disk });
  const readGoverningTsconfig = createGoverningTsconfigReader({
    files: repository.files,
    root: disk.root,
    readParsedTsconfig,
  });
  const aliasDeclarations = new Map<"repository", AliasDeclaration>();
  const readRepositoryAliasDeclaration = (): AliasDeclaration => {
    const known = aliasDeclarations.get("repository");
    if (known !== undefined) return known;
    const declaration = readAliasDeclaration({ files: repository.files, readTsconfigSettings });
    aliasDeclarations.set("repository", declaration);
    return declaration;
  };
  const aliasOrigins = new Map<string, ModuleOrigin>();

  const readAliasOrigin = ({
    file,
    specifier,
  }: {
    readonly file: RepoPath;
    readonly specifier: string;
  }): ModuleOrigin => {
    if (readRepositoryAliasDeclaration() === "none") return "outside";
    const config = readGoverningTsconfig({ file });
    if (config === undefined) return "outside";
    const { options } = readTsconfigSettings({ config });
    if (options.paths === undefined && options.baseUrl === undefined) return "outside";
    const key = `${config}\n${specifier}`;
    const known = aliasOrigins.get(key);
    if (known !== undefined) return known;
    const { resolvedModule } = syntaxApi.resolveModuleName(
      specifier,
      `${disk.root}/${file}`,
      options,
      host,
    );
    const origin = mapResolutionToOrigin({ resolved: resolvedModule, root: disk.root });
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

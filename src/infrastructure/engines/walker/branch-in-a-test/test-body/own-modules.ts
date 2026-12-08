import type typescript from "typescript";

import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { createDefaultJsoncParsePort } from "../../../../content-files/jsonc-parse.ts";
import { PACKAGE_MANIFEST } from "../../runner/pieces/dependency-files.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import { mapWalkerDiskToTypeScriptHost } from "../../runner/pieces/walker-disk-typescript-host.ts";
import type { WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import type { SyntaxApi } from "../../runner/toolchain/typescript-parse.ts";
import { createGoverningTsconfigReader, createParsedTsconfigReader } from "./governing-tsconfig.ts";

export type ModuleOrigin = "own" | "outside";

export type ReadModuleOrigin = (request: { readonly specifier: string }) => ModuleOrigin;

export type ModuleOriginReader = (request: {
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

export const createModuleOriginReader = (request: {
  readonly repository: WalkerRepository;
  readonly syntaxApi: SyntaxApi;
}): ModuleOriginReader => {
  const { repository, syntaxApi } = request;
  const { disk } = repository;
  const host = mapWalkerDiskToTypeScriptHost({ syntaxApi, disk });
  const ownPackageNames = readOwnPackageNames({ repository });
  const readParsedTsconfig = createParsedTsconfigReader({ syntaxApi, disk });
  const readGoverningTsconfig = createGoverningTsconfigReader({
    files: repository.files,
    root: disk.root,
    readParsedTsconfig,
  });
  const aliasOrigins = new Map<string, ModuleOrigin>();

  const readAliasOrigin = ({
    file,
    specifier,
  }: {
    readonly file: RepoPath;
    readonly specifier: string;
  }): ModuleOrigin => {
    const config = readGoverningTsconfig({ file });
    if (config === undefined) return "outside";
    const { options } = readParsedTsconfig({ config });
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

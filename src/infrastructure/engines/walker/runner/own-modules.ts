import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import {
  mapSpecifierToModuleOrigin,
  type ModuleOrigin,
} from "../../../../domain/runner/module-origin.ts";
import {
  createGoverningTsconfigReader,
  createTsconfigReaders,
  mapFilesToTsconfigs,
  type ReadTsconfigSettings,
} from "./governing-tsconfig.ts";
import { createConfigReach } from "./pieces/config-reach.ts";
import { locatedPackageManifestOf } from "./pieces/dependency-files.ts";
import type { WalkerRepository } from "./pieces/walker-piece.ts";
import { readModuleFile } from "./toolchain/typescript-config.ts";
import type { SyntaxApi } from "./toolchain/typescript-parse.ts";

export type ReadModuleOrigin = (request: { readonly specifier: string }) => ModuleOrigin;

export type ReadModuleOriginInRepository = (request: {
  readonly file: RepoPath;
  readonly specifier: string;
}) => ModuleOrigin;

const readOwnPackageNames = (request: {
  readonly repository: WalkerRepository;
}): readonly string[] => {
  const { disk, files } = request.repository;
  return files.flatMap((file) => {
    const manifest = locatedPackageManifestOf({
      file,
      readText: () => {
        const text = disk.readText({ path: `${disk.root}/${file}` });
        return text.outcome === "ok"
          ? text
          : {
              outcome: "failed",
              error: { kind: "file-unreadable", file, detail: text.error.detail },
            };
      },
    });
    const name = manifest.outcome === "ok" ? manifest.value?.get("name")?.value : undefined;
    return typeof name === "string" ? [name] : [];
  });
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
  const aliasTargets = new Map<string, RepoPath | undefined>();

  const readAliasTarget = ({
    file,
    specifier,
  }: {
    readonly file: RepoPath;
    readonly specifier: string;
  }): RepoPath | undefined => {
    if (readRepositoryAliasDeclaration() === "none") return undefined;
    const config = readGoverningTsconfig({ file });
    if (config === undefined) return undefined;
    const { options } = readTsconfigSettings({ config });
    if (options.paths === undefined && options.baseUrl === undefined) return undefined;
    const key = `${config}\n${specifier}`;
    if (aliasTargets.has(key)) return aliasTargets.get(key);
    const target = readModuleFile({ syntaxApi, disk, specifier, from: file, options });
    aliasTargets.set(key, target);
    return target;
  };

  return ({ file, specifier }) =>
    mapSpecifierToModuleOrigin({
      specifier,
      ownPackageNames,
      readAliasTarget: () => readAliasTarget({ file, specifier }),
    });
};

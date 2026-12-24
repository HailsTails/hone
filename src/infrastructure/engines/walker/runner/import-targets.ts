import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { createGoverningTsconfigReader, createTsconfigReaders } from "./governing-tsconfig.ts";
import type { WalkerRepository } from "./pieces/walker-piece.ts";
import { readModuleFile } from "./toolchain/typescript-config.ts";
import type { SyntaxApi } from "./toolchain/typescript-parse.ts";

export type ReadResolvedFile = (request: {
  readonly file: RepoPath;
  readonly specifier: string;
}) => RepoPath | undefined;

export const createResolvedFileReader = (request: {
  readonly repository: WalkerRepository;
  readonly syntaxApi: SyntaxApi;
}): ReadResolvedFile => {
  const { repository, syntaxApi } = request;
  const { disk } = repository;
  const { readParsedTsconfig, readTsconfigSettings } = createTsconfigReaders({ syntaxApi, disk });
  const readGoverningTsconfig = createGoverningTsconfigReader({
    files: repository.files,
    root: disk.root,
    readParsedTsconfig,
  });
  return ({ file, specifier }) => {
    const config = readGoverningTsconfig({ file });
    const options = config === undefined ? {} : readTsconfigSettings({ config }).options;
    return readModuleFile({ syntaxApi, disk, specifier, from: file, options });
  };
};

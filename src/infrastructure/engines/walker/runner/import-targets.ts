import type { ResolvedModule } from "../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { ImportForm } from "../../../../domain/runner/written-import-types.ts";
import { createGoverningTsconfigReader, createTsconfigReaders } from "./governing-tsconfig.ts";
import type { WalkerRepository } from "./pieces/walker-piece.ts";
import { type ModuleUsage, readResolvedModule } from "./toolchain/typescript-config.ts";
import type { SyntaxApi } from "./toolchain/typescript-parse.ts";

export type ReadResolvedModule = (request: {
  readonly file: RepoPath;
  readonly specifier: string;
  readonly form: ImportForm["form"];
}) => ResolvedModule;

const FORM_USAGE: Readonly<Record<ImportForm["form"], ModuleUsage>> = {
  "import-from": "file",
  "export-from": "file",
  "side-effect-import": "file",
  "import-type": "file",
  "module-mock": "file",
  "import-call": "import",
  "require-call": "require",
  "import-equals": "require",
};

export const createResolvedModuleReader = (request: {
  readonly repository: WalkerRepository;
  readonly syntaxApi: SyntaxApi;
}): ReadResolvedModule => {
  const { repository, syntaxApi } = request;
  const { disk } = repository;
  const { readParsedTsconfig, readTsconfigSettings } = createTsconfigReaders({ syntaxApi, disk });
  const readGoverningTsconfig = createGoverningTsconfigReader({
    files: repository.files,
    root: disk.root,
    readParsedTsconfig,
  });
  return ({ file, specifier, form }) => {
    const config = readGoverningTsconfig({ file });
    const options = config === undefined ? {} : readTsconfigSettings({ config }).options;
    return readResolvedModule({
      syntaxApi,
      disk,
      specifier,
      from: file,
      options,
      usage: FORM_USAGE[form],
    });
  };
};

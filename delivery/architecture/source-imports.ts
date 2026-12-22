import type {
  FileReadResult,
  FileTextPort,
} from "../../src/application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes } from "../../src/domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { RunnerFailures } from "../../src/domain/runner/runner-failure-types.ts";
import { createWrittenImportsReader } from "../../src/infrastructure/engines/walker/runner/import-specifier-sites.ts";
import type { TypeScriptParsePort } from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-parse.ts";
import {
  defaultTypeScriptPeers,
  loadParsePort,
} from "../../src/infrastructure/engines/walker/runner/toolchain/typescript-toolchain.ts";
import { createDefaultDirectoryTreePort } from "../../src/infrastructure/node/file-system/directory-tree-port.ts";
import { createDefaultDirectoryPort } from "../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { mapWrittenImportToModuleImport, type ModuleImport } from "./module-imports.ts";
import { listSourceFiles, type SourceFilesFailure, type SourceTree } from "./source-files.ts";

export type ReadImports<Import> = (request: {
  readonly file: string;
  readonly text: string;
}) => readonly Import[];

export type SourceImports<Import = ModuleImport> = {
  readonly file: string;
  readonly imports: readonly Import[];
};

export type SourceImportsFailure =
  | SourceFilesFailure
  | {
      readonly kind: "file-unread";
      readonly file: string;
      readonly failure: Extract<FileReadResult, { readonly outcome: "failed" }>["error"];
    }
  | { readonly kind: "parser-unloaded"; readonly failures: RunnerFailures };

type SourceReading<Import> = SourceTree & {
  readonly fileText: Pick<FileTextPort, "read">;
  readonly readImports: ReadImports<Import>;
};

const readFileImports = <Import>(
  request: SourceReading<Import> & { readonly file: string },
): Result<readonly SourceImports<Import>[], SourceImportsFailure> => {
  const { file } = request;
  const text = request.fileText.read({
    path: request.path.join({ segments: [request.repoRoot, file] }),
  });
  return text.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unread", file, failure: text.error } }
    : {
        outcome: "ok",
        value: [{ file, imports: request.readImports({ file, text: text.value }) }],
      };
};

export const readSourceImports = <Import>(
  request: SourceReading<Import>,
): Result<readonly SourceImports<Import>[], SourceImportsFailure> => {
  const files = listSourceFiles(request);
  return files.outcome === "failed"
    ? files
    : gatheredOutcomes({
        outcomes: files.value.map((file) => readFileImports({ ...request, file })),
      });
};

export const createRepositoryImportsReader =
  <Import>(options: {
    readonly load: typeof loadParsePort;
    readonly createReader: (request: {
      readonly parse: TypeScriptParsePort;
    }) => ReadImports<Import>;
  }) =>
  async (request: {
    readonly repoRoot: AbsolutePath;
  }): Promise<Result<readonly SourceImports<Import>[], SourceImportsFailure>> => {
    const parse = await options.load({
      peers: defaultTypeScriptPeers({ installRoot: request.repoRoot, installForm: "source" }),
    });
    return parse.outcome === "failed"
      ? { outcome: "failed", error: { kind: "parser-unloaded", failures: parse.error } }
      : readSourceImports({
          repoRoot: request.repoRoot,
          directory: createDefaultDirectoryPort({}),
          directoryTree: createDefaultDirectoryTreePort(),
          fileText: createDefaultFileTextPort({}),
          path: createDefaultPathPort({}),
          readImports: options.createReader({ parse: parse.value }),
        });
  };

const createModuleImportsReader = (options: {
  readonly parse: TypeScriptParsePort;
}): ReadImports<ModuleImport> => {
  const readWrittenImports = createWrittenImportsReader(options);
  return (request) => readWrittenImports(request).map(mapWrittenImportToModuleImport);
};

export const readRepositoryImports = createRepositoryImportsReader({
  load: loadParsePort,
  createReader: createModuleImportsReader,
});

export const readRepositoryWrittenImports = createRepositoryImportsReader({
  load: loadParsePort,
  createReader: createWrittenImportsReader,
});

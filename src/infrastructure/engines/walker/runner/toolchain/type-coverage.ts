import { failureDetailOf } from "../../../../../domain/failure-detail.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { AlongsideFile } from "../../../../../domain/rule-set/rule-set-types.ts";
import type { FilesWithoutTypes } from "../../../../../domain/runner/checks-run-report.ts";
import { createSlashedPath } from "../../../protocol/toolchain/slashed-path.ts";
import { mapFilesToTsconfigs } from "../../../protocol/toolchain/tsconfig-coverage.ts";
import { mapCompilerToReadTsconfig } from "../../../protocol/toolchain/typescript-compiler.ts";
import { createSharedSources, type SharedSources } from "./shared-sources.ts";
import type { CompilerOptions, Program, SyntaxApi, SyntaxTree } from "./typescript-parse.ts";

export type TypeProgram = {
  readonly program: Program;
  readonly readTree: (request: { readonly file: RepoPath }) => SyntaxTree | undefined;
};

export type CoveredFiles = {
  readonly files: readonly RepoPath[];
  readonly createTypeProgram: () => Result<TypeProgram, FilesWithoutTypes>;
};

export type TypeCoverage = {
  readonly covered: readonly CoveredFiles[];
  readonly uncovered: readonly RepoPath[];
};

export type ReadTypeCoverage = (request: { readonly files: readonly RepoPath[] }) => TypeCoverage;

type ParsedConfig = NonNullable<ReturnType<SyntaxApi["getParsedCommandLineOfConfigFile"]>>;

type ProgramRequest = {
  readonly syntaxApi: SyntaxApi;
  readonly slashedRoot: string;
  readonly tsconfig: RepoPath;
  readonly parsed: ParsedConfig | undefined;
  readonly files: readonly RepoPath[];
  readonly sources: SharedSources;
};

const createTsconfigProgram = (request: ProgramRequest): Result<TypeProgram, FilesWithoutTypes> => {
  const { syntaxApi, slashedRoot, tsconfig, parsed, files, sources } = request;
  const [refusal] = parsed?.errors ?? [];
  if (parsed === undefined || refusal !== undefined)
    return {
      outcome: "failed",
      error: {
        reason: "tsconfig-invalid",
        tsconfig,
        refusal:
          refusal === undefined
            ? { kind: "tsconfig-unparsed" }
            : {
                kind: "parser-text",
                parser: "typescript",
                text: syntaxApi.flattenDiagnosticMessageText(refusal.messageText, " "),
              },
        files: files.length,
      },
    };
  const { options } = parsed;
  const diskHost = syntaxApi.createCompilerHost(options);
  const program = sources.useSources({
    options,
    host: diskHost,
    build: (getSourceFile) => {
      const host = {
        ...diskHost,
        getSourceFile,
        useSourceOfProjectReferenceRedirect: () => true,
      };
      return syntaxApi.createProgram({
        rootNames: parsed.fileNames,
        options,
        ...(parsed.projectReferences === undefined
          ? {}
          : { projectReferences: parsed.projectReferences }),
        host,
      });
    },
  });
  return {
    outcome: "ok",
    value: { program, readTree: ({ file }) => program.getSourceFile(`${slashedRoot}/${file}`) },
  };
};

const createRepositoryProgram = (
  request: ProgramRequest,
): Result<TypeProgram, FilesWithoutTypes> => {
  try {
    return createTsconfigProgram(request);
  } catch (thrown) {
    return {
      outcome: "failed",
      error: {
        reason: "program-failed",
        stop: {
          kind: "typescript-threw",
          tsconfig: request.tsconfig,
          thrown: { kind: "parser-text", parser: "typescript", text: failureDetailOf({ thrown }) },
        },
        files: request.files.length,
      },
    };
  }
};

const listProgramsByParsing = (request: {
  readonly programs: readonly ProgramRequest[];
  readonly sources: SharedSources;
}): readonly ProgramRequest[] =>
  [
    ...Map.groupBy(request.programs, ({ parsed }) =>
      request.sources.mapOptionsToParsingKey(parsed?.options ?? {}),
    ).values(),
  ].flat();

export const createReadRepositoryCoverage =
  (options: { readonly syntaxApi: SyntaxApi; readonly repoRoot: AbsolutePath }): ReadTypeCoverage =>
  ({ files }) => {
    const { syntaxApi, repoRoot } = options;
    const slashedRoot = createSlashedPath([repoRoot]);
    const tsconfigs = mapFilesToTsconfigs({
      repoRoot,
      readTsconfig: mapCompilerToReadTsconfig(syntaxApi),
      files,
    });
    const sources = createSharedSources({ syntaxApi });
    const covering = Map.groupBy(tsconfigs.keys(), (file) => tsconfigs.get(file)?.file);
    const programs = [...covering].flatMap(([tsconfig, covered]) => {
      if (tsconfig === undefined) return [];
      const parsed = syntaxApi.getParsedCommandLineOfConfigFile(
        `${slashedRoot}/${tsconfig}`,
        {},
        { ...syntaxApi.sys, onUnRecoverableConfigFileDiagnostic: () => undefined },
      );
      return [{ syntaxApi, slashedRoot, tsconfig, parsed, files: covered, sources }];
    });
    return {
      covered: listProgramsByParsing({ programs, sources }).map((program) => ({
        files: program.files,
        createTypeProgram: () => createRepositoryProgram(program),
      })),
      uncovered: files.filter((file) => !tsconfigs.has(file)),
    };
  };

const createCaseProgram = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly root: string;
  readonly caseFiles: readonly AlongsideFile[];
}): TypeProgram => {
  const { syntaxApi, root } = request;
  const texts = new Map(
    request.caseFiles.map(({ fileName, source }) => [`${root}/${fileName}`, source]),
  );
  const options: CompilerOptions = {
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    target: syntaxApi.ScriptTarget.ESNext,
    module: syntaxApi.ModuleKind.ESNext,
    moduleDetection: syntaxApi.ModuleDetectionKind.Force,
    types: [],
  };
  const host = syntaxApi.createCompilerHost(options);
  const program = syntaxApi.createProgram({
    rootNames: [...texts.keys()],
    options,
    host: {
      ...host,
      directoryExists: () => true,
      fileExists: (name) => texts.has(name) || host.fileExists(name),
      readFile: (name) => texts.get(name) ?? host.readFile(name),
      getSourceFile: (name, language) => {
        const text = texts.get(name);
        return text === undefined
          ? host.getSourceFile(name, language)
          : syntaxApi.createSourceFile(name, text, language);
      },
    },
  });
  return { program, readTree: ({ file }) => program.getSourceFile(`${root}/${file}`) };
};

export const createReadCaseCoverage =
  (options: {
    readonly syntaxApi: SyntaxApi;
    readonly root: string;
    readonly caseFiles: readonly AlongsideFile[];
  }): ReadTypeCoverage =>
  ({ files }) => ({
    covered: [
      { files, createTypeProgram: () => ({ outcome: "ok", value: createCaseProgram(options) }) },
    ],
    uncovered: [],
  });

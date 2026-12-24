import type { CompilerHost, CompilerOptions, SyntaxApi, SyntaxTree } from "./typescript-parse.ts";

type ReadSource = CompilerHost["getSourceFile"];

export type SharedSources = {
  readonly mapOptionsToParsingKey: (options: CompilerOptions) => string;
  readonly useSources: <Built>(request: {
    readonly options: CompilerOptions;
    readonly host: Pick<CompilerHost, "readFile">;
    readonly build: (readSource: ReadSource) => Built;
  }) => Built;
};

export const createSharedSources = (request: { readonly syntaxApi: SyntaxApi }): SharedSources => {
  const { syntaxApi } = request;
  const registry = syntaxApi.createDocumentRegistry();
  const mapOptionsToParsingKey = (options: CompilerOptions): string => {
    const { importHelpers, isolatedModules, jsxImportSource, verbatimModuleSyntax } = options;
    const compilerKey = registry.getKeyForCompilationSettings({
      ...options,
      baseUrl: undefined,
      paths: undefined,
      pathsBasePath: undefined,
    });
    return JSON.stringify([
      compilerKey,
      { importHelpers, isolatedModules, jsxImportSource, verbatimModuleSyntax },
    ]);
  };
  let held: ReadonlyMap<string, SyntaxTree> = new Map();
  return {
    mapOptionsToParsingKey,
    useSources: ({ options, host, build }) => {
      const parsingKey = mapOptionsToParsingKey(options);
      const used = new Map<string, SyntaxTree>();
      const readTree = (...[fileName, language]: Parameters<ReadSource>) => {
        const text = host.readFile(fileName);
        return text === undefined
          ? undefined
          : syntaxApi.createSourceFile(fileName, text, language);
      };
      const built = build((fileName, language) => {
        const format = typeof language === "object" ? language.impliedNodeFormat : undefined;
        const key = [parsingKey, format, fileName].join("|");
        const tree = held.get(key) ?? readTree(fileName, language);
        if (tree !== undefined) used.set(key, tree);
        return tree;
      });
      held = used;
      return built;
    },
  };
};

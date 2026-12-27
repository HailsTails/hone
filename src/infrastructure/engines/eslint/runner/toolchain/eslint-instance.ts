import type * as TypescriptParserModule from "@typescript-eslint/parser";
import type { ESLint, Rule } from "eslint";

import type { CreateEslint, EslintSurfaceOptions } from "../eslint-port/eslint-surface.ts";
import type { LintedFile, LintedMessage } from "../eslint-port/linted-file.ts";
import type { InlineConfigPlugin } from "../native-exceptions/inline-config-rule.ts";
import type { EslintMajorBoundary, NearestLookupOptions } from "./eslint-major-boundary.ts";

export type { Rule } from "eslint";

export type TypescriptParser = typeof TypescriptParserModule;

type EslintEngine = Pick<
  ESLint,
  "isPathIgnored" | "calculateConfigForFile" | "lintFiles" | "lintText" | "findConfigFile"
>;

export type EslintClass = Pick<typeof ESLint, "version"> &
  (new (...options: ConstructorParameters<typeof ESLint>) => EslintEngine);

export type EslintModule = { readonly ESLint: EslintClass };

const lintedMessageOf = (message: ESLint.LintResult["messages"][number]): LintedMessage => ({
  ruleId: message.ruleId,
  ...(message.messageId === undefined ? {} : { messageId: message.messageId }),
  line: message.line,
  column: message.column,
  ...(message.endLine === undefined ? {} : { endLine: message.endLine }),
  ...(message.endColumn === undefined ? {} : { endColumn: message.endColumn }),
  message: message.message,
  ...(message.fatal === true ? { fatal: true } : {}),
});

export const lintedFileOf = (lintResult: ESLint.LintResult): LintedFile => ({
  filePath: lintResult.filePath,
  messages: lintResult.messages.map(lintedMessageOf),
});

type ReceivedRule = {
  readonly meta?: Rule.RuleMetaData;
  readonly create: (context: Rule.RuleContext) => Rule.RuleListener;
};

type ReceivedPlugin = { readonly rules: Readonly<Record<string, ReceivedRule>> };

const createOverrideConfig = (request: {
  readonly overrideConfig: NonNullable<EslintSurfaceOptions["overrideConfig"]>;
  readonly parser: TypescriptParser;
}): ESLint.Options["overrideConfig"] => {
  const plugins: Readonly<Record<string, ReceivedPlugin | InlineConfigPlugin>> =
    request.overrideConfig.plugins;
  return {
    ...request.overrideConfig,
    plugins,
    languageOptions: { parser: request.parser },
    files: [...request.overrideConfig.files],
    rules: Object.fromEntries(
      Object.entries(request.overrideConfig.rules).map(([ruleId, entry]) => [
        ruleId,
        typeof entry === "string" ? entry : [...entry],
      ]),
    ),
  };
};

const lookupOptionsOf = (request: {
  readonly nearestLookup: NearestLookupOptions;
  readonly options: EslintSurfaceOptions;
}): ESLint.Options => {
  const { flags } = request.nearestLookup;
  return request.options.overrideConfigFile === undefined && flags.length > 0
    ? { flags: [...flags] }
    : {};
};

export const createEslintOptions = (request: {
  readonly nearestLookup: NearestLookupOptions;
  readonly parser: TypescriptParser;
  readonly options: EslintSurfaceOptions;
}): ESLint.Options => {
  const { overrideConfig, matchedFiles, ignorePatterns, ...sharedOptions } = request.options;
  return {
    ...sharedOptions,
    ...lookupOptionsOf(request),
    ...(ignorePatterns === undefined ? {} : { ignorePatterns: [...ignorePatterns] }),
    ...(overrideConfig === undefined
      ? {}
      : { overrideConfig: createOverrideConfig({ overrideConfig, parser: request.parser }) }),
    ...(matchedFiles === undefined ? {} : { overrideConfig: { files: [...matchedFiles] } }),
  };
};

export const createEslintOn =
  (request: {
    readonly eslintClass: EslintClass;
    readonly boundary: EslintMajorBoundary;
    readonly typescriptParser: TypescriptParser;
  }): CreateEslint =>
  (create) => {
    const eslint = new request.eslintClass(
      createEslintOptions({
        nearestLookup: request.boundary.nearestLookup,
        parser: request.typescriptParser,
        options: create.options,
      }),
    );
    return {
      isPathIgnored: (query) => eslint.isPathIgnored(query.filePath),
      calculateConfigForFile: (query) => eslint.calculateConfigForFile(query.filePath),
      findConfigFile: (query) => eslint.findConfigFile(query.filePath),
      lintFiles: (lint) =>
        eslint.lintFiles([...lint.filePaths]).then((results) => results.map(lintedFileOf)),
      lintText: (lint) =>
        eslint
          .lintText(lint.code, { filePath: lint.filePath })
          .then((results) => results.map(lintedFileOf)),
    };
  };

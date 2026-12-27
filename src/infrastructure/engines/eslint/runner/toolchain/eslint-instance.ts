import type * as TypescriptParserModule from "@typescript-eslint/parser";
import type { ESLint } from "eslint";

import type { ParserText } from "../../../../../domain/report/parser-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { RunnerOutputFault } from "../../../../../domain/runner/runner-output-fault.ts";
import type { CaseVerdict } from "../../../../../domain/runner/runner-result-types.ts";
import { readDocumentFields } from "../../../../content-files/document-fields.ts";
import type { RuleOptions } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { parseInlineConfigComment } from "../native-exceptions/inline-config-parser.ts";
import {
  type InlineConfigNode,
  inlineConfigNodesSchema,
  type LoadedEslintPlugin,
} from "../pieces/eslint-plugin-schema.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import {
  type ResolvedConfig,
  type RuleState,
  resolvedConfigSchema,
  ruleStateOf,
} from "./eslint-config-schema.ts";
import type { EslintMajorBoundary, NearestLookupOptions } from "./eslint-major-boundary.ts";

export type { AST, Rule, SourceCode } from "eslint";

export const reservedNamespace = TOOL_IDENTITY.reservedEslintNamespace;

const INLINE_CONFIG_RULE = "inline-config";

export const WHOLE_FILE_LISTENER = "Program";

export const INLINE_CONFIG_RULE_ID = `${reservedNamespace}/${INLINE_CONFIG_RULE}`;

const GOVERNED_FILES: readonly string[] = ["**/*.{ts,tsx,mts,cts}"];

const PLUGIN_REDEFINITION_MESSAGE = "Cannot redefine plugin";

type InlineConfigMessageId = "inline-disable" | "inline-enable" | "inline-rule-config";

const INLINE_CONFIG_UNREADABLE = "inline-config-unreadable";

type InlineConfigContext = {
  readonly sourceCode: { readonly getInlineConfigNodes?: () => readonly unknown[] };
  readonly report: (
    descriptor:
      | {
          readonly node: unknown;
          readonly messageId: InlineConfigMessageId;
          readonly data: { readonly text: string };
        }
      | { readonly node: unknown; readonly messageId: typeof INLINE_CONFIG_UNREADABLE },
  ) => void;
};

type InlineConfigPlugin = {
  readonly rules: {
    readonly [INLINE_CONFIG_RULE]: {
      readonly meta: {
        readonly type: "problem";
        readonly schema: readonly [];
        readonly messages: Readonly<
          Record<InlineConfigMessageId | typeof INLINE_CONFIG_UNREADABLE, string>
        >;
      };
      readonly create: (context: InlineConfigContext) => {
        readonly [WHOLE_FILE_LISTENER]: (programNode?: unknown) => void;
      };
    };
  };
};

export type GovernedRule = {
  readonly ruleId: string;
  readonly options: RuleOptions;
};

export type EnabledRuleEntry = "error" | readonly ["error", ...RuleOptions];

export type TypescriptParser = typeof TypescriptParserModule;

export type GovernedPlugin = LoadedEslintPlugin | Pick<ESLint.Plugin, "meta" | "rules">;

export type GovernanceBlock = {
  readonly files: readonly string[];
  readonly languageOptions: { readonly parser: TypescriptParser };
  readonly plugins: Readonly<Record<string, GovernedPlugin | InlineConfigPlugin>>;
  readonly rules: Readonly<Record<string, EnabledRuleEntry>>;
};

export type EslintSurfaceOptions = {
  readonly cwd?: AbsolutePath;
  readonly overrideConfigFile?: true | string;
  readonly ignore?: false;
  readonly allowInlineConfig?: false;
  readonly overrideConfig?: GovernanceBlock;
  readonly matchedFiles?: readonly string[];
  readonly ignorePatterns?: readonly string[];
};

export type LintedMessage = {
  readonly ruleId: string | null;
  readonly messageId?: string;
  readonly line: number;
  readonly column: number;
  readonly endLine?: number;
  readonly endColumn?: number;
  readonly message: string;
  readonly fatal?: true;
};

export type LintedFile = {
  readonly filePath: string;
  readonly messages: readonly LintedMessage[];
};

export type EslintSurface = {
  readonly isPathIgnored: (request: { readonly filePath: string }) => Promise<boolean>;
  readonly calculateConfigForFile: (request: { readonly filePath: string }) => Promise<unknown>;
  readonly lintFiles: (request: {
    readonly filePaths: readonly string[];
  }) => Promise<readonly LintedFile[]>;
  readonly lintText: (request: {
    readonly code: string;
    readonly filePath: string;
  }) => Promise<readonly LintedFile[]>;
  readonly findConfigFile: (request: { readonly filePath: string }) => Promise<string | undefined>;
};

export type CreateEslint = (request: { readonly options: EslintSurfaceOptions }) => EslintSurface;

export type EslintToolchain = {
  readonly eslintVersion: string;
  readonly createEslint: CreateEslint;
  readonly boundary: EslintMajorBoundary;
  readonly typescriptParser: TypescriptParser;
};

export type IgnoredState = "ignored" | "checked";

export type ConfigFileSearch =
  | { readonly kind: "found"; readonly path: string }
  | { readonly kind: "none" }
  | { readonly kind: "unknown" };

const CONFIG_UNKNOWN: ConfigFileSearch = { kind: "unknown" };

const mapFoundToConfigFileSearch = (request: {
  readonly found: Result<string | undefined, RunnerFailure>;
}): ConfigFileSearch => {
  if (request.found.outcome === "failed") {
    return CONFIG_UNKNOWN;
  }
  return request.found.value === undefined
    ? { kind: "none" }
    : { kind: "found", path: request.found.value };
};

export type FileSetting =
  | { readonly ignored: "ignored" }
  | {
      readonly ignored: "checked";
      readonly states: readonly { readonly ruleId: string; readonly state: RuleState }[];
    };

export type FileReading = {
  readonly configFile: ConfigFileSearch;
  readonly setting: Result<FileSetting, RunnerFailure>;
};

export type FileReadings = ReadonlyMap<RepoPath, FileReading>;

export type FolderConfigFiles = ReadonlyMap<RepoPath, ConfigFileSearch>;

export type QueryInstance = {
  readonly read: (request: {
    readonly files: readonly RepoPath[];
    readonly ruleIds: readonly string[];
  }) => Promise<FileReadings>;
  readonly readConfigFiles: (request: {
    readonly folders: readonly RepoPath[];
  }) => Promise<FolderConfigFiles>;
};

export type GovernanceInstance = {
  readonly lintFiles: (request: {
    readonly files: readonly RepoPath[];
  }) => Promise<Result<readonly LintedFile[], RunnerFailure>>;
};

export type EslintPort = {
  readonly boundary: EslintMajorBoundary;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
  readonly createQueryInstance: (request: {
    readonly repoRoot: AbsolutePath;
    readonly configFile?: string;
  }) => QueryInstance;
  readonly createGovernanceInstance: (request: {
    readonly repoRoot: AbsolutePath;
    readonly plugins: Readonly<Record<string, GovernedPlugin>>;
    readonly rules: readonly GovernedRule[];
  }) => GovernanceInstance;
  readonly ignoredByConfig: (request: {
    readonly configFile: string;
    readonly cwd: AbsolutePath;
    readonly path: string;
  }) => Promise<Result<IgnoredState, RunnerFailure>>;
  readonly ignoredByPatterns: (request: {
    readonly cwd: AbsolutePath;
    readonly patterns: readonly string[];
    readonly paths: readonly string[];
  }) => Promise<Result<readonly IgnoredState[], RunnerFailure>>;
  readonly lintSourceCases: (request: {
    readonly cwd: AbsolutePath;
    readonly plugin: LoadedEslintPlugin;
    readonly pluginNamespace: string;
    readonly rule: string;
    readonly options: RuleOptions;
    readonly cases: readonly SourceCase[];
  }) => Promise<Result<readonly CaseVerdict[], RunnerFailure>>;
};

const commentText = (request: { readonly comment: InlineConfigNode }): string => {
  switch (request.comment.type) {
    case "Line":
      return `//${request.comment.value}`.trim();
    case "Block":
      return `/*${request.comment.value}*/`.trim();
  }
};

const selectionReach = (request: {
  readonly named: readonly string[];
  readonly ruleIds: readonly string[];
}): "names-selected-rule" | "names-no-selected-rule" =>
  request.named.some((ruleId) => request.ruleIds.includes(ruleId))
    ? "names-selected-rule"
    : "names-no-selected-rule";

export const mapCommentToMessageId = (request: {
  readonly text: string;
  readonly ruleIds: readonly string[];
}): InlineConfigMessageId | "not-reported" => {
  const parsed = parseInlineConfigComment({ text: request.text });
  switch (parsed.kind) {
    case "disable": {
      if (
        parsed.ruleIds.length > 0 &&
        selectionReach({ named: parsed.ruleIds, ruleIds: request.ruleIds }) ===
          "names-no-selected-rule"
      ) {
        return "not-reported";
      }
      return "inline-disable";
    }
    case "enable":
      return parsed.ruleIds.length === 0 ||
        selectionReach({ named: parsed.ruleIds, ruleIds: request.ruleIds }) ===
          "names-selected-rule"
        ? "inline-enable"
        : "not-reported";
    case "rule-config": {
      if (
        selectionReach({ named: parsed.ruleIds, ruleIds: request.ruleIds }) ===
        "names-no-selected-rule"
      ) {
        return "not-reported";
      }
      return "inline-rule-config";
    }
    case "unparseable-rule-config":
      return "inline-rule-config";
    case "not-an-exception":
      return "not-reported";
  }
};

const reportedComment = (request: {
  readonly context: InlineConfigContext;
  readonly comment: InlineConfigNode;
  readonly ruleIds: readonly string[];
}): void => {
  const messageId = mapCommentToMessageId({
    text: request.comment.value,
    ruleIds: request.ruleIds,
  });
  if (messageId === "not-reported") {
    return;
  }
  request.context.report({
    node: request.comment,
    messageId,
    data: { text: commentText({ comment: request.comment }) },
  });
};

const reportedProgram = (request: {
  readonly context: InlineConfigContext;
  readonly programNode: unknown;
  readonly ruleIds: readonly string[];
}): void => {
  const configNodes = inlineConfigNodesSchema.safeParse(
    request.context.sourceCode.getInlineConfigNodes?.(),
  );
  if (!configNodes.success) {
    request.context.report({ node: request.programNode, messageId: INLINE_CONFIG_UNREADABLE });
    return;
  }
  configNodes.data.forEach((comment) => {
    reportedComment({ context: request.context, comment, ruleIds: request.ruleIds });
  });
};

const createInlineConfigPlugin = (request: {
  readonly ruleIds: readonly string[];
}): InlineConfigPlugin => ({
  rules: {
    [INLINE_CONFIG_RULE]: {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          "inline-disable": "{{text}}",
          "inline-enable": "{{text}}",
          "inline-rule-config": "{{text}}",
          [INLINE_CONFIG_UNREADABLE]: "inline configuration comments could not be read",
        },
      },
      create: (context) => ({
        [WHOLE_FILE_LISTENER]: (programNode) =>
          reportedProgram({ context, programNode, ruleIds: request.ruleIds }),
      }),
    },
  },
});

export const enabledRuleEntry = (request: { readonly options: RuleOptions }): EnabledRuleEntry =>
  request.options.length === 0 ? "error" : ["error", ...request.options];

export const createGovernanceConfig = (request: {
  readonly plugins: Readonly<Record<string, GovernedPlugin>>;
  readonly rules: readonly GovernedRule[];
  readonly parser: TypescriptParser;
}): GovernanceBlock => ({
  files: GOVERNED_FILES,
  languageOptions: { parser: request.parser },
  plugins: {
    ...request.plugins,
    [reservedNamespace]: createInlineConfigPlugin({
      ruleIds: request.rules.map((governed) => governed.ruleId),
    }),
  },
  rules: Object.fromEntries(
    [...request.rules, { ruleId: INLINE_CONFIG_RULE_ID, options: [] }].map(
      (governed): [string, EnabledRuleEntry] => [
        governed.ruleId,
        enabledRuleEntry({ options: governed.options }),
      ],
    ),
  ),
});

const createGovernanceOptions = (request: {
  readonly cwd: AbsolutePath;
  readonly plugins: Readonly<Record<string, GovernedPlugin>>;
  readonly rules: readonly GovernedRule[];
  readonly parser: TypescriptParser;
}): EslintSurfaceOptions => ({
  cwd: request.cwd,
  overrideConfigFile: true,
  ignore: false,
  allowInlineConfig: false,
  overrideConfig: createGovernanceConfig({
    plugins: request.plugins,
    rules: request.rules,
    parser: request.parser,
  }),
});

const mapThrownToEslintText = (thrown: unknown): ParserText<"eslint"> => ({
  kind: "parser-text",
  parser: "eslint",
  text: thrown instanceof Error ? thrown.message : String(thrown),
});

const createToolFailure = (thrown: unknown): Result<never, RunnerFailure> => ({
  outcome: "failed",
  error: { kind: "tool-failed", detail: mapThrownToEslintText(thrown) },
});

const createQueryFailure = (thrown: unknown): Result<never, RunnerFailure> => {
  const detail = mapThrownToEslintText(thrown);
  return {
    outcome: "failed",
    error: detail.text.includes(PLUGIN_REDEFINITION_MESSAGE)
      ? { kind: "plugin-conflict", detail }
      : { kind: "team-config-unloadable", detail },
  };
};

type LintedCase = {
  readonly caseName: string;
  readonly messages: readonly LintedMessage[];
};

const createSurface = (request: {
  readonly createEslint: CreateEslint;
  readonly options: EslintSurfaceOptions;
}): Promise<Result<EslintSurface, RunnerFailure>> =>
  Promise.resolve()
    .then(() => request.createEslint({ options: request.options }))
    .then(
      (surface): Result<EslintSurface, RunnerFailure> => ({ outcome: "ok", value: surface }),
      createToolFailure,
    );

const actedOn = <T>(request: {
  readonly surface: EslintSurface;
  readonly act: (surface: EslintSurface) => Promise<T>;
  readonly onRejected: (thrown: unknown) => Result<never, RunnerFailure>;
}): Promise<Result<T, RunnerFailure>> =>
  Promise.resolve()
    .then(() => request.act(request.surface))
    .then(
      (acted): Result<T, RunnerFailure> => ({ outcome: "ok", value: acted }),
      request.onRejected,
    );

const onSurface = <T>(request: {
  readonly surface: Promise<Result<EslintSurface, RunnerFailure>>;
  readonly act: (surface: EslintSurface) => Promise<T>;
  readonly onRejected: (thrown: unknown) => Result<never, RunnerFailure>;
}): Promise<Result<T, RunnerFailure>> =>
  request.surface.then((built) =>
    built.outcome === "failed"
      ? built
      : actedOn({ surface: built.value, act: request.act, onRejected: request.onRejected }),
  );

const ignoredStateOf = (request: {
  readonly eslint: EslintSurface;
  readonly file: string;
}): Promise<IgnoredState> =>
  request.eslint
    .isPathIgnored({ filePath: request.file })
    .then((ignored): IgnoredState => (ignored ? "ignored" : "checked"));

type FileConfig = Result<ResolvedConfig, RunnerFailure>;

const mapResolvedToFileConfig = (request: {
  readonly file: RepoPath;
  readonly resolved: Result<unknown, RunnerFailure>;
}): FileConfig => {
  if (request.resolved.outcome === "failed") {
    return request.resolved;
  }
  if (request.resolved.value === undefined) {
    return { outcome: "ok", value: undefined };
  }
  const config = readDocumentFields({
    schema: resolvedConfigSchema,
    document: request.resolved.value,
  });
  return config.outcome === "ok"
    ? config
    : {
        outcome: "failed",
        error: {
          kind: "runner-invalid-output",
          detail: { kind: "file-config-refused", file: request.file, fields: config.error },
        },
      };
};

type SharedSurface = { readonly surface: Promise<Result<EslintSurface, RunnerFailure>> };

type SurfaceQuery = SharedSurface & {
  readonly file: RepoPath;
  readonly ruleIds: readonly string[];
};

const readCheckedSetting = async (
  request: SurfaceQuery,
): Promise<Result<FileSetting, RunnerFailure>> => {
  if (request.ruleIds.length === 0) {
    return { outcome: "ok", value: { ignored: "checked", states: [] } };
  }
  const resolved = await onSurface({
    surface: request.surface,
    act: (eslint) => eslint.calculateConfigForFile({ filePath: request.file }),
    onRejected: createQueryFailure,
  });
  const config = mapResolvedToFileConfig({ file: request.file, resolved });
  if (config.outcome === "failed") return config;
  return {
    outcome: "ok",
    value: {
      ignored: "checked",
      states: request.ruleIds.map((ruleId) => ({
        ruleId,
        state: ruleStateOf({ resolved: config.value, ruleId }),
      })),
    },
  };
};

const readFileSetting = async (
  request: SurfaceQuery,
): Promise<Result<FileSetting, RunnerFailure>> => {
  const ignored = await onSurface({
    surface: request.surface,
    act: (eslint) => ignoredStateOf({ eslint, file: request.file }),
    onRejected: createQueryFailure,
  });
  if (ignored.outcome === "failed") return ignored;
  switch (ignored.value) {
    case "ignored":
      return { outcome: "ok", value: { ignored: "ignored" } };
    case "checked":
      return readCheckedSetting(request);
  }
};

const readConfigFile = (
  request: SharedSurface & { readonly path: RepoPath },
): Promise<ConfigFileSearch> =>
  onSurface({
    surface: request.surface,
    act: (eslint) => eslint.findConfigFile({ filePath: request.path }),
    onRejected: createToolFailure,
  }).then((found) => mapFoundToConfigFileSearch({ found }));

const readFile = async (request: SurfaceQuery): Promise<readonly [RepoPath, FileReading]> => {
  const setting = await readFileSetting(request);
  const configFile = await readConfigFile({ surface: request.surface, path: request.file });
  return [request.file, { configFile, setting }];
};

const createQueryOnSurface = (request: SharedSurface): QueryInstance => ({
  read: ({ files, ruleIds }) =>
    Promise.all(files.map((file) => readFile({ ...request, file, ruleIds }))).then(
      (readings) => new Map(readings),
    ),
  readConfigFiles: ({ folders }) =>
    Promise.all(
      folders.map((folder) =>
        readConfigFile({ ...request, path: folder }).then(
          (configFile): readonly [RepoPath, ConfigFileSearch] => [folder, configFile],
        ),
      ),
    ).then((configFiles) => new Map(configFiles)),
});

const lintedCaseOf = (request: {
  readonly eslint: EslintSurface;
  readonly sourceCase: SourceCase;
}): Promise<LintedCase> =>
  request.eslint
    .lintText({ code: request.sourceCase.source, filePath: request.sourceCase.fileName })
    .then((linted) => ({
      caseName: request.sourceCase.name,
      messages: linted.flatMap((file) => file.messages),
    }));

const lintedCasesOf = (request: {
  readonly eslint: EslintSurface;
  readonly cases: readonly SourceCase[];
}): Promise<readonly LintedCase[]> =>
  Promise.all(
    request.cases.map((sourceCase) => lintedCaseOf({ eslint: request.eslint, sourceCase })),
  );

const unreadableCaseOf = (request: {
  readonly lintedCases: readonly LintedCase[];
}): LintedCase | undefined =>
  request.lintedCases.find((lintedCase) =>
    lintedCase.messages.some(
      (message) =>
        message.ruleId === INLINE_CONFIG_RULE_ID && message.messageId === INLINE_CONFIG_UNREADABLE,
    ),
  );

const ruleLessCaseOf = (request: {
  readonly lintedCases: readonly LintedCase[];
}): LintedCase | undefined =>
  request.lintedCases.find((lintedCase) =>
    lintedCase.messages.some((message) => message.ruleId === null),
  );

const mapLintedCaseToFault = (request: { readonly lintedCase: LintedCase }): RunnerOutputFault => ({
  kind: "case-unlinted",
  caseName: request.lintedCase.caseName,
  messages: request.lintedCase.messages
    .filter((message) => message.ruleId === null)
    .map((message) => ({ kind: "parser-text", parser: "eslint", text: message.message })),
});

const caseVerdictOf = (request: {
  readonly lintedCase: LintedCase;
  readonly ruleId: string;
}): CaseVerdict => ({
  caseName: request.lintedCase.caseName,
  flaggedLines: request.lintedCase.messages
    .filter((message) => message.ruleId === request.ruleId)
    .map((message) => message.line),
});

const mapLintedCasesToVerdicts = (request: {
  readonly lintedCases: Result<readonly LintedCase[], RunnerFailure>;
  readonly ruleId: string;
}): Result<readonly CaseVerdict[], RunnerFailure> => {
  if (request.lintedCases.outcome === "failed") {
    return request.lintedCases;
  }
  const lintedCases = request.lintedCases.value;
  const unreadableCase = unreadableCaseOf({ lintedCases });
  if (unreadableCase !== undefined) {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "case-inline-config-unreadable",
          caseName: unreadableCase.caseName,
        },
      },
    };
  }
  const ruleLessCase = ruleLessCaseOf({ lintedCases });
  if (ruleLessCase !== undefined) {
    return {
      outcome: "failed",
      error: {
        kind: "runner-invalid-output",
        detail: mapLintedCaseToFault({ lintedCase: ruleLessCase }),
      },
    };
  }
  return {
    outcome: "ok",
    value: lintedCases.map((lintedCase) => caseVerdictOf({ lintedCase, ruleId: request.ruleId })),
  };
};

const readSourceCaseVerdicts = (request: {
  readonly toolchain: EslintToolchain;
  readonly cwd: AbsolutePath;
  readonly plugin: LoadedEslintPlugin;
  readonly pluginNamespace: string;
  readonly rule: string;
  readonly options: RuleOptions;
  readonly cases: readonly SourceCase[];
}): Promise<Result<readonly CaseVerdict[], RunnerFailure>> => {
  const ruleId = `${request.pluginNamespace}/${request.rule}`;
  return onSurface({
    surface: createSurface({
      createEslint: request.toolchain.createEslint,
      options: createGovernanceOptions({
        cwd: request.cwd,
        parser: request.toolchain.typescriptParser,
        plugins: { [request.pluginNamespace]: request.plugin },
        rules: [{ ruleId, options: request.options }],
      }),
    }),
    act: (eslint) => lintedCasesOf({ eslint, cases: request.cases }),
    onRejected: createToolFailure,
  }).then((lintedCases) => mapLintedCasesToVerdicts({ lintedCases, ruleId }));
};

export const createEslintPort = (options: {
  readonly toolchain: EslintToolchain;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
}): EslintPort => ({
  boundary: options.toolchain.boundary,
  reusedRuleSources: options.reusedRuleSources,
  createQueryInstance: (request) =>
    createQueryOnSurface({
      surface: createSurface({
        createEslint: options.toolchain.createEslint,
        options:
          request.configFile === undefined
            ? { cwd: request.repoRoot }
            : { cwd: request.repoRoot, overrideConfigFile: request.configFile },
      }),
    }),
  createGovernanceInstance: (request) => {
    const surface = createSurface({
      createEslint: options.toolchain.createEslint,
      options: createGovernanceOptions({
        cwd: request.repoRoot,
        plugins: request.plugins,
        rules: request.rules,
        parser: options.toolchain.typescriptParser,
      }),
    });
    return {
      lintFiles: (lint) =>
        lint.files.length === 0
          ? Promise.resolve({ outcome: "ok", value: [] })
          : onSurface({
              surface,
              act: (eslint) => eslint.lintFiles({ filePaths: lint.files }),
              onRejected: createToolFailure,
            }),
    };
  },
  ignoredByConfig: (request) =>
    onSurface({
      surface: createSurface({
        createEslint: options.toolchain.createEslint,
        options: {
          cwd: request.cwd,
          overrideConfigFile: request.configFile,
          matchedFiles: [request.path],
        },
      }),
      act: (eslint) => ignoredStateOf({ eslint, file: request.path }),
      onRejected: createQueryFailure,
    }),
  ignoredByPatterns: (request) =>
    onSurface({
      surface: createSurface({
        createEslint: options.toolchain.createEslint,
        options: {
          cwd: request.cwd,
          overrideConfigFile: true,
          ignorePatterns: request.patterns,
          matchedFiles: request.paths,
        },
      }),
      act: (eslint) => Promise.all(request.paths.map((file) => ignoredStateOf({ eslint, file }))),
      onRejected: createToolFailure,
    }),
  lintSourceCases: (request) =>
    readSourceCaseVerdicts({ ...request, toolchain: options.toolchain }),
});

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

const overrideConfigOf = (request: {
  readonly overrideConfig: NonNullable<EslintSurfaceOptions["overrideConfig"]>;
}): ESLint.Options["overrideConfig"] => ({
  ...request.overrideConfig,
  files: [...request.overrideConfig.files],
  rules: Object.fromEntries(
    Object.entries(request.overrideConfig.rules).map(([ruleId, entry]) => [
      ruleId,
      typeof entry === "string" ? entry : [...entry],
    ]),
  ),
});

const lookupOptionsOf = (request: {
  readonly nearestLookup: NearestLookupOptions;
  readonly options: EslintSurfaceOptions;
}): ESLint.Options => {
  const { flags } = request.nearestLookup;
  return request.options.overrideConfigFile === undefined && flags.length > 0
    ? { flags: [...flags] }
    : {};
};

export const eslintOptionsOf = (request: {
  readonly nearestLookup: NearestLookupOptions;
  readonly options: EslintSurfaceOptions;
}): ESLint.Options => {
  const { overrideConfig, matchedFiles, ignorePatterns, ...sharedOptions } = request.options;
  return {
    ...sharedOptions,
    ...lookupOptionsOf(request),
    ...(ignorePatterns === undefined ? {} : { ignorePatterns: [...ignorePatterns] }),
    ...(overrideConfig === undefined
      ? {}
      : { overrideConfig: overrideConfigOf({ overrideConfig }) }),
    ...(matchedFiles === undefined ? {} : { overrideConfig: { files: [...matchedFiles] } }),
  };
};

export const createEslintOn =
  (request: {
    readonly eslintClass: EslintClass;
    readonly boundary: EslintMajorBoundary;
  }): CreateEslint =>
  (create) => {
    const eslint = new request.eslintClass(
      eslintOptionsOf({ nearestLookup: request.boundary.nearestLookup, options: create.options }),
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

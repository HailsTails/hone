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
import {
  createInlineConfigPlugin,
  INLINE_CONFIG_RULE_ID,
  INLINE_CONFIG_UNREADABLE,
} from "../native-exceptions/inline-config-rule.ts";
import type { LoadedEslintPlugin } from "../pieces/eslint-plugin-schema.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import {
  type ResolvedConfig,
  resolvedConfigSchema,
  ruleStateOf,
} from "../toolchain/eslint-config-schema.ts";
import type {
  ConfigFileSearch,
  FileReading,
  FileSetting,
  IgnoredState,
  QueryInstance,
} from "./config-reading.ts";
import type { EslintPort } from "./eslint-port.ts";
import type {
  CreateEslint,
  EslintSurface,
  EslintSurfaceOptions,
  EslintToolchain,
  GovernanceBlock,
} from "./eslint-surface.ts";
import {
  createEnabledRuleEntry,
  type EnabledRuleEntry,
  type GovernedRule,
} from "./governed-rules.ts";
import type { LintedMessage } from "./linted-file.ts";
import type { GovernedPlugin } from "./plugin-rule.ts";

const reservedNamespace = TOOL_IDENTITY.reservedEslintNamespace;

const GOVERNED_FILES: readonly string[] = ["**/*.{ts,tsx,mts,cts}"];

const PLUGIN_REDEFINITION_MESSAGE = "Cannot redefine plugin";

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

export const createGovernanceConfig = (request: {
  readonly plugins: Readonly<Record<string, GovernedPlugin>>;
  readonly rules: readonly GovernedRule[];
}): GovernanceBlock => ({
  files: GOVERNED_FILES,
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
        createEnabledRuleEntry({ options: governed.options }),
      ],
    ),
  ),
});

const createGovernanceOptions = (request: {
  readonly cwd: AbsolutePath;
  readonly plugins: Readonly<Record<string, GovernedPlugin>>;
  readonly rules: readonly GovernedRule[];
}): EslintSurfaceOptions => ({
  cwd: request.cwd,
  overrideConfigFile: true,
  ignore: false,
  allowInlineConfig: false,
  overrideConfig: createGovernanceConfig({
    plugins: request.plugins,
    rules: request.rules,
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

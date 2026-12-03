import { z } from "zod";

import type {
  EngineCheck,
  NamedEngineRunRequest,
  NamedEslintRunRequest,
} from "../../../../../application/ports/engine/engine-run.ts";
import type {
  CheckedVersionOneProjection,
  ProjectionMeasurement,
  VersionOneMeasurementRequest,
} from "../../../../../application/ports/upgrade/version-one-measurement.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import {
  type CheckAddressText,
  checkNamesOf,
} from "../../../../../domain/language-layer/check-address-text.ts";
import {
  type AnsweredByPlace,
  answeredByPlaceOf,
} from "../../../../../domain/records/answering/records-by-place.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { exclusionOf } from "../../../../../domain/repository/exclusion.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import type {
  ProjectedFile,
  ProjectionEntry,
} from "../../../../../domain/runner/checks-run-report.ts";
import type {
  ChecksProjectionProblem,
  ChecksSliceProblem,
} from "../../../../../domain/runner/checks-run-report.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { NativeException } from "../../../../../domain/runner/runner-result-types.ts";
import type { EslintConfigLookup } from "../../../../../domain/settings/eslint-config-lookup.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import type {
  NamedChecksRunner,
  ChecksRunProjection,
  NamedChecksRunReport,
} from "../../../protocol/checks/checks-runner-types.ts";
import { eslintPieceSettingsSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import { toolchainBoundNamedChecksRunner } from "../../../protocol/toolchain/toolchain-bound-runner.ts";
import {
  nestedVersionTwoFoldersOf,
  SETTINGS_FILE_NAME,
} from "../config-roots/checks-nested-repositories.ts";
import {
  answeredWithin,
  type ChecksSlice,
  type ChecksSlices,
  declarationPathOf,
  slicesOf,
} from "../config-roots/checks-slices.ts";
import {
  configLookupDeclaring,
  folderConfigurationOf,
  teamConfigLookupFor,
} from "../config-roots/config-lookup.ts";
import { cachedGoverningIgnores } from "../config-roots/governing-config.ts";
import { findLeftOverProjectionFiles } from "../config-roots/projection-removals.ts";
import {
  nestedConfigurationFoldersOf,
  unprojectedFoldersOf,
} from "../config-roots/projection-slices.ts";
import { conformedNamedCases, parsedPluginOf } from "../conformance/eslint-conform.ts";
import {
  CHECKS_PLUGIN_NAMESPACE,
  checkRuleIdOf,
  eslintRuleIdsOf,
} from "../hone-plugin/check-rule-id.ts";
import type { ChecksPlugin } from "../hone-plugin/checks-plugin.ts";
import { honePluginAt, honePluginFailureText } from "../hone-plugin/hone-plugin.ts";
import { namedLintedFindingsOf } from "../lint-findings/checks-lint-findings.ts";
import {
  MISNAMED_DISABLE_RULE,
  MISNAMED_DISABLE_RULE_ID,
  misnamedDisableRule,
} from "../lint-findings/misnamed-disable-rule.ts";
import {
  queriedFiles,
  queriedFilesOf,
  projectionEffectOf,
  namedQueryExceptionsOf,
  type QueriedFiles,
} from "../native-exceptions/checks-queried-files.ts";
import { trackedNamedExceptionsOf } from "../native-exceptions/checks-tracked-exceptions.ts";
import { scriptOptionJudge } from "../native-exceptions/script-option-effect.ts";
import {
  eslintPluginModuleSchema,
  type LoadedEslintPlugin,
} from "../pieces/eslint-plugin-schema.ts";
import { mergeNamespacePlugins } from "../pieces/namespace-plugin.ts";
import {
  findRepeatedRule,
  mapRulesToNamespaceSources,
  type NamespaceSources,
} from "../pieces/namespace-sources.ts";
import type { PieceRule, ReusedRulePort } from "../pieces/reused-rule-port.ts";
import {
  checksProjectionText,
  type ProjectedCheck,
  type ProjectedPlugin,
} from "../projection/checks-projection.ts";
import { type CoreInstall, coreInstallOf } from "../projection/core-install.ts";
import {
  checksPluginImportOf,
  type ProjectionFailure,
  projectedNamedChecksOf,
} from "../projection/projected-checks.ts";
import {
  type ChecksProjectionOutputs,
  createChecksProjectionOutputs,
} from "../projection/projection-kinds.ts";
import { type ProjectionStates, projectionStateAt } from "../projection/projection-states.ts";
import {
  type GeneratedProjectionState as GeneratedState,
  createNamespacePluginImport,
  createReusedRulesImport,
  type PluginImport,
  pluginImportOf,
  projectionState,
} from "../projection/projection.ts";
import type { QueryInstance } from "../toolchain/eslint-instance.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import type { ChecksRunnerPorts, EslintPlatformPorts } from "./checks-ports.ts";
import { checksRepositoryOver } from "./checks-repository.ts";
import type {
  ChecksRunFailure,
  ChecksProjectionState,
  SelectedNamedCheck,
  VersionOneRuleId,
} from "./checks-run-types.ts";
import { selectedNamedChecksOf } from "./checks-selection.ts";
import { findUnavailableChecks, mapBindingsToReusedSources } from "./reused-rule-requirements.ts";

type Outcome<Value> = Result<Value, ChecksRunFailure>;
type MeasuredRun = Outcome<ProjectionMeasurement<NamedChecksRunReport>>;

export type EslintChecksRunner = NamedChecksRunner<NamedEslintRunRequest> & {
  readonly measureVersionOne: (request: VersionOneMeasurementRequest) => Promise<MeasuredRun>;
};

const measurementOf = (request: {
  readonly result: Outcome<NamedChecksRunReport>;
  readonly unappliedSlices?: readonly RepoPath[];
}): MeasuredRun =>
  request.result.outcome === "failed"
    ? request.result
    : {
        outcome: "ok",
        value: { report: request.result.value, unappliedSlices: request.unappliedSlices ?? [] },
      };

const NO_PROJECTION_REACH: Pick<
  NamedChecksRunReport,
  "nestedConfigurations" | "unprojectedFolders"
> = {
  nestedConfigurations: [],
  unprojectedFolders: [],
};
const NO_FINDINGS = {
  hits: [],
  nativeExceptions: [],
  measured: [],
  inapplicable: [],
  misnamedRuleIds: [],
  unavailableChecks: [],
};

const reportAs = (request: {
  readonly projection: ChecksRunProjection;
  readonly slices: readonly ChecksProjectionProblem[];
}): Outcome<NamedChecksRunReport> => ({
  outcome: "ok",
  value: {
    ...NO_FINDINGS,
    ...NO_PROJECTION_REACH,
    ...request.projection,
    slices: request.slices,
  },
});

const toolFailed = (request: {
  readonly detail: string;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } => ({
  outcome: "failed",
  error: { kind: "tool-failed", detail: request.detail },
});

const projectionFailureOf = (request: { readonly failure: ProjectionFailure }): RunnerFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "piece-invalid":
      return failure;
    case "check-unknown":
      return {
        kind: "tool-failed",
        detail: `${failure.address} names no check that runs on ESLint`,
      };
  }
};

const toolChecksOf = (request: {
  readonly run: Pick<NamedEngineRunRequest, "checks">;
}): readonly EngineCheck[] =>
  (request.run.checks ?? []).filter(({ symptom }) => symptom.ruleSet === TOOL_RULE_SET);

const versionOneRuleIdsOf = (
  request: Pick<NamedEngineRunRequest, "bindings">,
): readonly VersionOneRuleId[] => {
  const namesByOldRule = Map.groupBy(
    request.bindings.flatMap(({ address, settings, ruleSet }) => {
      const parsed = eslintPieceSettingsSchema.safeParse(settings);
      const names = checkNamesOf({ text: address });
      if (!parsed.success || names === undefined || ruleSet !== TOOL_RULE_SET) return [];
      const { pluginNamespace, rule } = parsed.data;
      return [
        {
          ruleId: `${pluginNamespace}/${rule}`,
          replacement: checkRuleIdOf({
            check: { name: names.check, symptom: { name: names.symptom } },
          }),
        },
      ];
    }),
    ({ ruleId }) => ruleId,
  );
  return [...namesByOldRule].map(([ruleId, names]) => ({
    ruleId,
    replacedBy: [...new Set(names.map(({ replacement }) => replacement))],
  }));
};

const lookupRequestOf = (request: {
  readonly run: NamedEngineRunRequest;
  readonly platform: EslintPlatformPorts;
}) => ({
  fileText: request.platform.fileText,
  path: request.platform.path,
  repoRoot: request.run.repoRoot,
  trackedPaths: request.run.trackedPaths,
});

const lookupOf = (request: {
  readonly run: NamedEngineRunRequest;
  readonly platform: EslintPlatformPorts;
}): EslintConfigLookup =>
  configLookupDeclaring({
    ...lookupRequestOf(request),
    declared: request.run.declaredConfigLookup,
  });

const slicesOver = (request: {
  readonly run: NamedEngineRunRequest;
  readonly lookup: EslintConfigLookup;
  readonly configuration: RepoPath;
}): ChecksSlices =>
  slicesOf({
    trackedPaths: request.run.trackedPaths,
    declared: request.run.declaredConfigRoots,
    lookup: request.lookup,
    nestedRepositories: nestedVersionTwoFoldersOf({ trackedPaths: request.run.trackedPaths }),
    configuration: request.configuration,
  });

const queryInstanceOf = (request: {
  readonly run: NamedEngineRunRequest;
  readonly platform: EslintPlatformPorts;
  readonly ports: ChecksRunnerPorts;
  readonly lookup: EslintConfigLookup;
  readonly settingsFile: string;
}): Result<QueryInstance, RunnerFailure> => {
  const lookup = teamConfigLookupFor({
    ...lookupRequestOf(request),
    lookup: request.lookup,
    settingsFile: request.settingsFile,
  });
  if (lookup.outcome === "failed") {
    return lookup;
  }
  return {
    outcome: "ok",
    value: request.ports.eslint.createQueryInstance(
      lookup.value.kind === "repository-root"
        ? { repoRoot: request.run.repoRoot, configFile: lookup.value.configFile }
        : { repoRoot: request.run.repoRoot },
    ),
  };
};

const loadedPlugin = (request: {
  readonly plugin: ChecksPlugin;
  readonly checkRuleIds: readonly string[];
}): Result<LoadedEslintPlugin, RunnerFailure> => {
  const loaded = eslintPluginModuleSchema.safeParse({
    default: {
      ...request.plugin,
      rules: {
        ...request.plugin.rules,
        [MISNAMED_DISABLE_RULE]: misnamedDisableRule({ checkRuleIds: request.checkRuleIds }),
      },
    },
  });
  return loaded.success
    ? { outcome: "ok", value: loaded.data.default }
    : toolFailed({
        detail: `the Hone plugin is not an ESLint plugin: ${z.prettifyError(loaded.error)}`,
      });
};

const builtPlugin = async (request: {
  readonly run: NamedEngineRunRequest;
  readonly checkRuleIds: readonly string[];
  readonly ports: ChecksRunnerPorts;
  readonly platform: EslintPlatformPorts;
  readonly reusedRules: ReusedRulePort;
}): Promise<Result<LoadedEslintPlugin, RunnerFailure>> => {
  const plugin = await honePluginAt({
    checks: toolChecksOf({ run: request.run }),
    installRoot: request.run.installRoot,
    fileText: request.platform.fileText,
    path: request.platform.path,
    modules: request.platform.modules,
    boundary: request.ports.eslint.boundary,
    reusedRules: request.reusedRules,
  });
  return plugin.outcome === "failed"
    ? toolFailed({ detail: honePluginFailureText({ failure: plugin.error }) })
    : loadedPlugin({ plugin: plugin.value, checkRuleIds: request.checkRuleIds });
};

type PluginSource = NonNullable<ProjectedCheck["plugin"]>;

type ModuleSource = Extract<PluginSource, { readonly module: string }>;

type ReusedSource = Extract<PluginSource, { readonly reuses: unknown }>;

const pluginSourcesOf = (request: {
  readonly projected: readonly ProjectedCheck[];
  readonly ports: Pick<ChecksRunnerPorts, "path">;
}): Result<readonly NamespaceSources<PluginSource>[], RunnerFailure> => {
  const rules = request.projected.flatMap(({ plugin }) =>
    plugin === undefined
      ? []
      : [{ namespace: plugin.namespace, rule: plugin.rule, source: plugin }],
  );
  const repeated = findRepeatedRule(rules);
  if (repeated !== undefined) {
    return toolFailed({
      detail: `several checks enable the ESLint rule ${repeated.namespace}/${repeated.rule}`,
    });
  }
  return {
    outcome: "ok",
    value: mapRulesToNamespaceSources({
      rules,
      mapSourceToKey: (plugin) => pluginOriginOf({ ...request, plugin }),
    }).toSorted((left, right) => left.namespace.localeCompare(right.namespace, "en")),
  };
};

const modulePathOf = (request: {
  readonly ports: Pick<ChecksRunnerPorts, "path">;
  readonly plugin: ModuleSource;
}): string =>
  request.ports.path.join({ segments: [request.plugin.pieceRoot, request.plugin.module] });

const pluginOriginOf = (request: {
  readonly ports: Pick<ChecksRunnerPorts, "path">;
  readonly plugin: PluginSource;
}): string => {
  const { plugin } = request;
  return "reuses" in plugin ? plugin.reuses : modulePathOf({ ...request, plugin });
};

const createReusedPlugin = (request: {
  readonly plugin: ReusedSource;
  readonly rules: readonly string[];
  readonly reusedRules: ReusedRulePort;
}): Result<readonly LoadedEslintPlugin[], RunnerFailure> => {
  const { plugin } = request;
  const rules = everyOk({
    entries: request.rules,
    resolve: (rule): Result<readonly [string, PieceRule], RunnerFailure> => {
      const reused = request.reusedRules.read({ reuses: plugin.reuses, rule });
      return reused.outcome === "failed"
        ? toolFailed({
            detail: `the ${plugin.namespace} plugin reuses the rule ${rule}, which ${plugin.reuses} does not hold`,
          })
        : { outcome: "ok", value: [rule, reused.value] };
    },
  });
  return rules.outcome === "failed"
    ? rules
    : { outcome: "ok", value: [{ rules: Object.fromEntries(rules.value) }] };
};

const loadPluginSource = async (request: {
  readonly plugin: PluginSource;
  readonly rules: readonly string[];
  readonly platform: EslintPlatformPorts;
  readonly ports: ChecksRunnerPorts;
  readonly reusedRules: ReusedRulePort;
}): Promise<Result<readonly LoadedEslintPlugin[], RunnerFailure>> => {
  const { plugin } = request;
  if ("reuses" in plugin) {
    return createReusedPlugin({ plugin, rules: request.rules, reusedRules: request.reusedRules });
  }
  const path = modulePathOf({ ...request, plugin });
  const parsed = parsedPluginOf({ loaded: await request.platform.modules.load({ path }) });
  return parsed.outcome === "failed"
    ? toolFailed({
        detail: `the plugin module ${path} could not be loaded: ${parsed.error.detail}`,
      })
    : { outcome: "ok", value: [parsed.value] };
};

const externalPluginsOf = async (request: {
  readonly projected: readonly ProjectedCheck[];
  readonly platform: EslintPlatformPorts;
  readonly ports: ChecksRunnerPorts;
  readonly reusedRules: ReusedRulePort;
}): Promise<Result<readonly (readonly [string, LoadedEslintPlugin])[], RunnerFailure>> => {
  const sources = pluginSourcesOf(request);
  if (sources.outcome === "failed") return sources;
  return gatheredOutcomes({
    outcomes: await Promise.all(
      sources.value.map(
        async ({
          namespace,
          sources: plugins,
          rules,
        }): Promise<Result<readonly (readonly [string, LoadedEslintPlugin])[], RunnerFailure>> => {
          const loaded = gatheredOutcomes({
            outcomes: await Promise.all(
              plugins.map((plugin, index) =>
                loadPluginSource({
                  ...request,
                  plugin,
                  rules: rules.flatMap(({ rule, source }) => (source === index ? [rule] : [])),
                }),
              ),
            ),
          });
          return loaded.outcome === "failed"
            ? loaded
            : {
                outcome: "ok",
                value: [[namespace, mergeNamespacePlugins({ plugins: loaded.value, rules })]],
              };
        },
      ),
    ),
  });
};

type SliceRequest = {
  readonly run: NamedEslintRunRequest;
  readonly projected: readonly ProjectedCheck[];
  readonly ports: ChecksRunnerPorts;
  readonly slices: ChecksSlices;
};

type ExpectedFiles = {
  readonly root: ProjectedFile;
  readonly packages: readonly ProjectedFile[];
  readonly declarations: readonly ProjectedFile[];
};

type ProjectionStatus = {
  readonly projection: GeneratedState;
  readonly projectionFile: RepoPath;
  readonly slices: readonly ChecksProjectionProblem[];
};

const reportProjection = (request: {
  readonly projection: ChecksProjectionState;
  readonly projectionFile: RepoPath;
}): ChecksRunProjection => {
  const { projection, projectionFile } = request;
  switch (projection) {
    case "current":
      return { projection };
    case "not-included":
      return { projection, projectionFile, recovery: { kind: "include-projection" } };
    case "missing":
    case "out-of-date":
      return { projection, projectionFile };
  }
};

const importingDirectoryOf = (request: {
  readonly run: NamedEngineRunRequest;
  readonly ports: ChecksRunnerPorts;
  readonly slice: ChecksSlice;
}): Result<AbsolutePath, RunnerFailure> => {
  const { directory } = request.slice;
  if (directory === undefined) {
    return { outcome: "ok", value: request.run.repoRoot };
  }
  const resolved = request.ports.path.resolve({
    path: request.ports.path.join({ segments: [request.run.repoRoot, directory] }),
  });
  return resolved.outcome === "ok"
    ? resolved
    : toolFailed({
        detail: `${directory} does not resolve to a folder of ${request.run.repoRoot}`,
      });
};

type SliceImporting = {
  readonly ports: Pick<ChecksRunnerPorts, "path">;
  readonly installRoot: AbsolutePath;
  readonly install: CoreInstall;
  readonly importingDirectory: AbsolutePath;
};

const createSourceImport = (
  request: SliceImporting & { readonly source: PluginSource },
): PluginImport => {
  const { source } = request;
  if ("reuses" in source) {
    return createReusedRulesImport({ ...request, path: request.ports.path, reuses: source.reuses });
  }
  return pluginImportOf({
    ...request,
    path: request.ports.path,
    pieceRoot: source.pieceRoot,
    pluginModule: source.module,
  });
};

const createSourceSpecifier = (
  request: SliceImporting & { readonly namespace: string; readonly source: PluginSource },
): Result<readonly string[], RunnerFailure> => {
  const imported = createSourceImport(request);
  if (imported.placement === "importable") return { outcome: "ok", value: [imported.specifier] };
  return toolFailed({
    detail: `the ${request.namespace} plugin source ${pluginOriginOf({ ports: request.ports, plugin: request.source })} cannot be imported from ${request.importingDirectory}`,
  });
};

const createProjectedPlugin = (
  request: SliceImporting & { readonly plugin: NamespaceSources<PluginSource> },
): Result<readonly ProjectedPlugin[], RunnerFailure> => {
  const { namespace, sources, rules } = request.plugin;
  const specifiers = gatheredOutcomes({
    outcomes: sources.map((source) => createSourceSpecifier({ ...request, namespace, source })),
  });
  if (specifiers.outcome === "failed") return specifiers;
  return { outcome: "ok", value: [{ namespace, specifiers: specifiers.value, rules }] };
};

const createProjectedPlugins = (
  request: SliceImporting & { readonly projected: readonly ProjectedCheck[] },
): Result<readonly ProjectedPlugin[], RunnerFailure> => {
  const sources = pluginSourcesOf(request);
  if (sources.outcome === "failed") return sources;
  return gatheredOutcomes({
    outcomes: sources.value.map((plugin) => createProjectedPlugin({ ...request, plugin })),
  });
};

const expectedSliceOf = (
  request: Omit<SliceRequest, "slices"> & { readonly slice: ChecksSlice },
): Result<ProjectedFile, RunnerFailure> => {
  const { installRoot } = request.run;
  const install = request.ports.coreInstall({ installRoot });
  if (install.outcome === "failed") return install;
  const importing = importingDirectoryOf(request);
  if (importing.outcome === "failed") return importing;
  const importingRequest = {
    path: request.ports.path,
    importingDirectory: importing.value,
    installRoot,
    install: install.value,
  };
  const plugins = createProjectedPlugins({
    ...importingRequest,
    ports: request.ports,
    projected: request.projected,
  });
  if (plugins.outcome === "failed") return plugins;
  const pluginImport = checksPluginImportOf(importingRequest);
  if (pluginImport.placement !== "importable") {
    return toolFailed({ detail: `the Hone plugin cannot be imported from ${importing.value}` });
  }
  const namespacePluginImport = createNamespacePluginImport(importingRequest);
  if (namespacePluginImport.placement !== "importable") {
    return toolFailed({
      detail: `the namespace plugin cannot be imported from ${importing.value}`,
    });
  }
  return {
    outcome: "ok",
    value: {
      kind: "write",
      file: request.slice.file,
      text: checksProjectionText({
        kind: request.run.projectionKind,
        pluginImport: pluginImport.specifier,
        namespacePluginImport: namespacePluginImport.specifier,
        plugins: plugins.value,
        checks: request.projected,
        answered: answeredWithin({ answered: request.run.answered, slice: request.slice }),
      }),
    },
  };
};

const buildExpectedDeclarations = (request: {
  readonly slices: ChecksSlices;
  readonly outputs: ChecksProjectionOutputs;
  readonly boundary: EslintMajorBoundary;
}): readonly ProjectedFile[] => {
  if (request.outputs.kind === "ts") {
    return [];
  }
  const { declaration } = request.outputs;
  const { declarationText } = request.boundary;
  return [request.slices.root, ...request.slices.packages].map((slice) => ({
    kind: "write",
    file: declarationPathOf({ slice, declaration }),
    text: declarationText,
  }));
};

const expectedFilesOf = (request: SliceRequest): Result<ExpectedFiles, RunnerFailure> => {
  const root = expectedSliceOf({ ...request, slice: request.slices.root });
  if (root.outcome === "failed") {
    return root;
  }
  const packages = gatheredOutcomes({
    outcomes: request.slices.packages.map((slice) =>
      listedOutcome({ outcome: expectedSliceOf({ ...request, slice }) }),
    ),
  });
  return packages.outcome === "failed"
    ? packages
    : {
        outcome: "ok",
        value: {
          root: root.value,
          packages: packages.value,
          declarations: buildExpectedDeclarations({
            slices: request.slices,
            outputs: createChecksProjectionOutputs({ kind: request.run.projectionKind }),
            boundary: request.ports.eslint.boundary,
          }),
        },
      };
};

const sliceStateOf = (request: {
  readonly states: ProjectionStates;
  readonly expected: ProjectedFile;
}): Result<GeneratedState, RunnerFailure> => {
  const current = projectionStateAt({ states: request.states, file: request.expected.file });
  return current.outcome === "failed"
    ? current
    : {
        outcome: "ok",
        value: projectionState({ current: current.value, generated: request.expected.text }),
      };
};

const packageProblemOf = (request: {
  readonly states: ProjectionStates;
  readonly expected: ProjectedFile;
}): Result<readonly ChecksSliceProblem[], RunnerFailure> => {
  const state = sliceStateOf(request);
  if (state.outcome === "failed") {
    return state;
  }
  return {
    outcome: "ok",
    value: state.value === "current" ? [] : [{ file: request.expected.file, state: state.value }],
  };
};

type ProjectionStatusRequest = SliceRequest & { readonly platform: EslintPlatformPorts };

const currentProjectionStatus = (
  request: ProjectionStatusRequest,
): Result<ProjectionStatus, RunnerFailure> => {
  const expected = expectedFilesOf(request);
  if (expected.outcome === "failed") {
    return expected;
  }
  const { root, packages, declarations } = expected.value;
  const repository = request.ports.repositoryAt({ repoRoot: request.run.repoRoot });
  const states = repository.projectionFiles.currentOf({
    files: [root, ...packages, ...declarations].map(({ file }) => file),
  });
  if (states.outcome === "failed") {
    return states;
  }
  const rootState = sliceStateOf({ states: states.value, expected: root });
  if (rootState.outcome === "failed") {
    return rootState;
  }
  const problems = gatheredOutcomes({
    outcomes: [...packages, ...declarations].map((file) =>
      packageProblemOf({ states: states.value, expected: file }),
    ),
  });
  if (problems.outcome === "failed") return problems;
  const removals = findLeftOverProjectionFiles({
    ...request.platform,
    ...request.run,
    slices: request.slices,
  }).map((file): ChecksProjectionProblem => ({
    file,
    state: "left-over",
  }));
  return {
    outcome: "ok",
    value: {
      projection: rootState.value,
      projectionFile: root.file,
      slices: [...problems.value, ...removals],
    },
  };
};

const unconfiguredSlicesOf = (request: {
  readonly run: NamedEngineRunRequest;
  readonly platform: EslintPlatformPorts;
  readonly slices: ChecksSlices;
}): readonly ChecksSliceProblem[] =>
  request.slices.packages.flatMap((slice): readonly ChecksSliceProblem[] =>
    slice.directory !== undefined &&
    request.run.declaredConfigRoots.includes(slice.directory) &&
    folderConfigurationOf({
      fileText: request.platform.fileText,
      path: request.platform.path,
      repoRoot: request.run.repoRoot,
      folder: slice.directory,
    }) === "unconfigured"
      ? [{ file: slice.file, state: "unconfigured", recovery: { kind: "generate-configuration" } }]
      : [],
  );

type LintRequest = {
  readonly answeredByPlace: AnsweredByPlace;
  readonly run: NamedEngineRunRequest;
  readonly selected: readonly SelectedNamedCheck[];
  readonly checkRuleIds: readonly string[];
  readonly projectionSelected: readonly SelectedNamedCheck[];
  readonly plugins: Readonly<Record<string, LoadedEslintPlugin>>;
  readonly queried: QueriedFiles;
  readonly query: QueryInstance;
  readonly ports: ChecksRunnerPorts;
  readonly versionOneRuleIds: readonly VersionOneRuleId[];
};

type LintFindings = Pick<
  NamedChecksRunReport,
  "hits" | "nativeExceptions" | "measured" | "misnamedRuleIds"
>;

const lintSelected = async (request: LintRequest): Promise<Outcome<readonly LintFindings[]>> => {
  const { run, ports } = request;
  const repository = ports.repositoryAt({ repoRoot: run.repoRoot });
  const linted = await ports.eslint
    .createGovernanceInstance({
      repoRoot: run.repoRoot,
      plugins: request.plugins,
      rules: [
        ...request.selected.map((entry) => ({ ruleId: entry.ruleId, options: entry.options })),
        { ruleId: MISNAMED_DISABLE_RULE_ID, options: [] },
      ],
    })
    .lintFiles({ files: run.files });
  return linted.outcome === "failed"
    ? linted
    : gatheredOutcomes({
        outcomes: linted.value.map((file) =>
          listedOutcome({
            outcome: namedLintedFindingsOf({
              linted: file,
              path: ports.path,
              repoRoot: run.repoRoot,
              sourceLines: repository.sourceLines,
              selected: request.selected,
              checkRuleIds: request.checkRuleIds,
              versionOneRuleIds: request.versionOneRuleIds,
            }),
          }),
        ),
      });
};

const readTrackedExceptions = (
  request: LintRequest,
): Promise<Outcome<LintFindings["nativeExceptions"]>> => {
  const { run, ports } = request;
  const repository = ports.repositoryAt({ repoRoot: run.repoRoot });
  return trackedNamedExceptionsOf({
    packageScriptsAt: repository.packageScriptsAt,
    suppressionsAt: repository.suppressionsAt,
    trackedPaths: run.trackedPaths,
    selected: request.projectionSelected,
    judge: scriptOptionJudge({
      query: request.query,
      eslint: ports.eslint,
      path: ports.path,
      repoRoot: run.repoRoot,
      checked: request.queried.checked.map((checked) => checked.file),
    }),
  });
};

const lintedReport = async (
  request: LintRequest & { readonly status: ProjectionStatus },
): Promise<Outcome<NamedChecksRunReport>> => {
  const findings = await lintSelected(request);
  if (findings.outcome === "failed") {
    return findings;
  }
  const tracked = await readTrackedExceptions(request);
  return tracked.outcome === "failed"
    ? tracked
    : {
        outcome: "ok",
        value: {
          hits: findings.value.flatMap((found) => found.hits),
          nativeExceptions: [
            ...namedQueryExceptionsOf({
              selected: request.projectionSelected,
              answeredByPlace: request.answeredByPlace,
              queried: request.queried,
            }),
            ...findings.value.flatMap((found) => found.nativeExceptions),
            ...tracked.value,
          ],
          measured: findings.value.flatMap((found) => found.measured),
          inapplicable: [],
          ...NO_PROJECTION_REACH,
          ...reportProjection(request.status),
          slices: request.status.slices,
          misnamedRuleIds: findings.value.flatMap((found) => found.misnamedRuleIds),
          unavailableChecks: [],
        },
      };
};

const projectionWhenNotInEffect = (request: {
  readonly status: ProjectionStatus;
}): ChecksProjectionState =>
  request.status.projection === "current" &&
  request.status.slices.every(
    (slice) => slice.state !== "out-of-date" && slice.state !== "left-over",
  )
    ? "not-included"
    : request.status.projection;

const unappliedPackageSlicesOf = (request: {
  readonly answeredByPlace: AnsweredByPlace;
  readonly packageFiles: readonly RepoPath[];
  readonly selected: readonly SelectedNamedCheck[];
  readonly queried: QueriedFiles;
}): readonly RepoPath[] => {
  const directories = request.packageFiles.map((file) => ({
    file,
    prefix: file.slice(0, file.lastIndexOf("/") + 1),
  }));
  const checkedByDirectory = Map.groupBy(
    request.queried.checked,
    ({ file }) =>
      directories
        .filter(({ prefix }) => file.startsWith(prefix))
        .toSorted((left, right) => right.prefix.length - left.prefix.length)[0]?.file,
  );
  return directories.flatMap(({ file }) => {
    const checked = checkedByDirectory.get(file) ?? [];
    return projectionEffectOf({
      selected: request.selected,
      answeredByPlace: request.answeredByPlace,
      queried: { checked, ignored: [] },
    }) === "not-in-effect"
      ? [file]
      : [];
  });
};

const projectionReachOf = (request: {
  readonly trackedPaths: readonly RepoPath[];
  readonly files: readonly RepoPath[];
  readonly settingsFile: string;
  readonly lookup: EslintConfigLookup;
  readonly selected: readonly SelectedNamedCheck[];
  readonly answeredByPlace: AnsweredByPlace;
  readonly queried: QueriedFiles;
}): Pick<NamedChecksRunReport, "nestedConfigurations" | "unprojectedFolders"> => {
  if (request.lookup === "repository-root") return NO_PROJECTION_REACH;
  const nestedConfigurations = nestedConfigurationFoldersOf(request).filter((folder) => {
    const checked = request.queried.checked.filter(
      ({ file }) => exclusionOf({ path: file, excluded: [folder] }) === "excluded",
    );
    return (
      checked.length > 0 &&
      projectionEffectOf({ ...request, queried: { checked, ignored: [] } }) === "not-in-effect"
    );
  });
  const unprojectedFolders = unprojectedFoldersOf(request);
  return { nestedConfigurations, unprojectedFolders };
};

type QueriedRunRequest = Omit<
  LintRequest,
  "queried" | "query" | "projectionSelected" | "answeredByPlace"
> & {
  readonly platform: EslintPlatformPorts;
  readonly status: ProjectionStatus;
  readonly lookup: EslintConfigLookup;
  readonly versionOneProjection: CheckedVersionOneProjection | undefined;
};

const queryFiles = (
  request: Pick<QueriedRunRequest, "run" | "ports" | "versionOneProjection" | "status"> &
    Pick<LintRequest, "query" | "projectionSelected">,
): Promise<Outcome<QueriedFiles>> => {
  const source = request.versionOneProjection;
  const lookup = {
    query: request.query,
    files: request.run.files,
    ruleIds: request.projectionSelected.map((entry) => entry.ruleId),
    location: {
      path: request.ports.path,
      repoRoot: request.run.repoRoot,
      governingIgnoreOf: cachedGoverningIgnores({ eslint: request.ports.eslint }),
    },
  };
  return source === undefined
    ? queriedFilesOf({
        ...lookup,
        projectionFile: request.status.projectionFile,
      })
    : queriedFiles({
        ...lookup,
        location: {
          ...lookup.location,
          names: { settingsFile: source.settingsFile, projectionFile: source.projectionFile },
        },
      });
};

const restrictReportToReach = (request: {
  readonly report: NamedChecksRunReport;
  readonly reach: Pick<NamedChecksRunReport, "nestedConfigurations" | "unprojectedFolders">;
}): NamedChecksRunReport => {
  const withoutParentProjection = request.reach.unprojectedFolders.map(({ folder }) => folder);
  return {
    ...request.report,
    ...request.reach,
    nativeExceptions: request.report.nativeExceptions.filter(
      (exception) =>
        exception.kind !== "config-override" ||
        exclusionOf({ path: exception.file, excluded: withoutParentProjection }) === "checked",
    ),
  };
};

const queriedRun = async (request: QueriedRunRequest): Promise<MeasuredRun> => {
  const source = request.versionOneProjection;
  const settingsFile = source?.settingsFile ?? SETTINGS_FILE_NAME;
  const query = queryInstanceOf({ ...request, settingsFile });
  if (query.outcome === "failed") {
    return query;
  }
  const projectionSelected = request.selected.map((entry) => ({
    ...entry,
    ruleId: source?.rules.get(entry.address) ?? entry.ruleId,
  }));
  const queried = await queryFiles({ ...request, query: query.value, projectionSelected });
  if (queried.outcome === "failed") {
    return queried;
  }
  const inspected = {
    selected: projectionSelected,
    answeredByPlace: answeredByPlaceOf({ answered: request.run.answered }),
    queried: queried.value,
  };
  const report =
    projectionEffectOf(inspected) === "not-in-effect"
      ? reportAs({
          projection: reportProjection({
            ...request.status,
            projection: projectionWhenNotInEffect(request),
          }),
          slices: request.status.slices,
        })
      : await lintedReport({
          ...request,
          projectionSelected,
          answeredByPlace: inspected.answeredByPlace,
          query: query.value,
          queried: queried.value,
        });
  if (report.outcome === "failed") return report;
  const reach = projectionReachOf({
    ...inspected,
    trackedPaths: request.run.trackedPaths,
    files: request.run.files,
    settingsFile,
    lookup: request.lookup,
  });
  return measurementOf({
    result: {
      outcome: "ok",
      value: restrictReportToReach({
        report:
          report.value.projection === "current" &&
          report.value.measured.length === 0 &&
          reach.nestedConfigurations.length > 0
            ? { ...report.value, projectionFile: request.status.projectionFile }
            : report.value,
        reach,
      }),
    },
    unappliedSlices:
      source === undefined
        ? []
        : unappliedPackageSlicesOf({ ...inspected, packageFiles: source.packageFiles }),
  });
};

type ProjectedRunRequest = {
  readonly run: NamedEngineRunRequest;
  readonly configuration: RepoPath;
  readonly ports: ChecksRunnerPorts;
  readonly platform: EslintPlatformPorts;
  readonly versionOneProjection: CheckedVersionOneProjection | undefined;
  readonly projectionStatusOf: (
    request: Pick<SliceRequest, "projected" | "slices">,
  ) => Result<ProjectionStatus, RunnerFailure>;
};

const readProjectionStatus = (
  request: ProjectedRunRequest & Pick<SliceRequest, "projected" | "slices">,
): Result<ProjectionStatus, RunnerFailure> => {
  const written = request.projectionStatusOf(request);
  return written.outcome === "failed"
    ? written
    : {
        outcome: "ok",
        value: {
          ...written.value,
          slices: [...written.value.slices, ...unconfiguredSlicesOf(request)],
        },
      };
};

const loadPlugins = async (
  request: Pick<ProjectedRunRequest, "run" | "ports" | "platform"> & {
    readonly projected: readonly ProjectedCheck[];
    readonly checkRuleIds: readonly string[];
    readonly reusedRules: ReusedRulePort;
  },
): Promise<Result<LintRequest["plugins"], RunnerFailure>> => {
  const plugin = await builtPlugin(request);
  if (plugin.outcome === "failed") return plugin;
  const external = await externalPluginsOf(request);
  return external.outcome === "failed"
    ? external
    : {
        outcome: "ok",
        value: {
          [CHECKS_PLUGIN_NAMESPACE]: plugin.value,
          ...Object.fromEntries(external.value),
        },
      };
};

type AvailableChecksRequest = ProjectedRunRequest & {
  readonly selected: readonly SelectedNamedCheck[];
  readonly projected: readonly ProjectedCheck[];
  readonly status: ProjectionStatus;
  readonly lookup: EslintConfigLookup;
};

const lintAvailableChecks = async (request: AvailableChecksRequest): Promise<MeasuredRun> => {
  const { run, selected, projected } = request;
  const reused = await request.ports.eslint.reusedRuleSources.read({
    sources: mapBindingsToReusedSources({ bindings: run.bindings }),
  });
  if (reused.outcome === "failed") return reused;
  const unavailableChecks = findUnavailableChecks({
    bindings: run.bindings,
    states: reused.value.states,
  });
  const unavailable = new Set(unavailableChecks.map(({ check }) => check));
  const runnable = selected.filter(({ address }) => !unavailable.has(address));
  const checkRuleIds = [
    ...eslintRuleIdsOf({ checks: toolChecksOf({ run }) }),
    ...selected.map(({ ruleId }) => ruleId),
  ];
  const plugins = await loadPlugins({
    ...request,
    projected: projected.filter(({ symptom, check }) => {
      const address: CheckAddressText = `${symptom}#${check}`;
      return !unavailable.has(address);
    }),
    checkRuleIds,
    reusedRules: reused.value.rules,
  });
  if (plugins.outcome === "failed") return plugins;
  const measured = await queriedRun({
    ...request,
    selected: runnable,
    checkRuleIds,
    plugins: plugins.value,
    versionOneRuleIds: versionOneRuleIdsOf(run),
  });
  return measured.outcome === "failed"
    ? measured
    : {
        outcome: "ok",
        value: { ...measured.value, report: { ...measured.value.report, unavailableChecks } },
      };
};

const projectedRun = async (request: ProjectedRunRequest): Promise<MeasuredRun> => {
  const { run } = request;
  const checks = run.checks ?? [];
  const projected = projectedNamedChecksOf({ checks, bindings: run.bindings });
  if (projected.outcome === "failed") {
    return { outcome: "failed", error: projectionFailureOf({ failure: projected.error }) };
  }
  const selected = selectedNamedChecksOf({ checks, projected: projected.value });
  if (selected.outcome === "failed" || selected.value.length === 0) {
    return selected.outcome === "failed"
      ? selected
      : measurementOf({ result: reportAs({ projection: { projection: "current" }, slices: [] }) });
  }
  const lookup = lookupOf(request);
  const slices = slicesOver({ run, lookup, configuration: request.configuration });
  const read = readProjectionStatus({ ...request, projected: projected.value, slices });
  if (read.outcome === "failed") {
    return read;
  }
  const status = read.value;
  if (status.projection === "missing" || status.slices.some((slice) => slice.state === "missing")) {
    return measurementOf({ result: reportAs({ ...status, projection: reportProjection(status) }) });
  }
  return lintAvailableChecks({
    ...request,
    selected: selected.value,
    projected: projected.value,
    status,
    lookup,
  });
};

const projectedFilesOf = (request: {
  readonly run: NamedEslintRunRequest;
  readonly ports: ChecksRunnerPorts;
  readonly platform: EslintPlatformPorts;
}): Outcome<readonly ProjectionEntry[]> => {
  const projected = projectedNamedChecksOf({
    checks: request.run.checks ?? [],
    bindings: request.run.bindings,
  });
  if (projected.outcome === "failed") {
    return { outcome: "failed", error: projectionFailureOf({ failure: projected.error }) };
  }
  const selected = selectedNamedChecksOf({
    checks: request.run.checks ?? [],
    projected: projected.value,
  });
  if (selected.outcome === "failed" || selected.value.length === 0) {
    return selected.outcome === "failed" ? selected : { outcome: "ok", value: [] };
  }
  const slices = slicesOver({
    run: request.run,
    lookup: lookupOf(request),
    configuration: createChecksProjectionOutputs({ kind: request.run.projectionKind })
      .configuration,
  });
  const expected = expectedFilesOf({ ...request, projected: projected.value, slices });
  if (expected.outcome === "failed") return expected;
  const { root, packages, declarations } = expected.value;
  const removals = findLeftOverProjectionFiles({ ...request.platform, ...request.run, slices }).map(
    (file): ProjectionEntry => ({ kind: "remove", file }),
  );
  return { outcome: "ok", value: [root, ...packages, ...declarations, ...removals] };
};

export const checksRunnerOver = (request: {
  readonly ports: ChecksRunnerPorts;
  readonly platform: EslintPlatformPorts;
}): EslintChecksRunner => ({
  run: async (run) => {
    const measured = await projectedRun({
      ...request,
      run,
      configuration: createChecksProjectionOutputs({ kind: run.projectionKind }).configuration,
      versionOneProjection: undefined,
      projectionStatusOf: (status) => currentProjectionStatus({ ...request, ...status, run }),
    });
    return measured.outcome === "failed"
      ? measured
      : { outcome: "ok", value: measured.value.report };
  },
  measureVersionOne: ({ run, projection }) =>
    projectedRun({
      ...request,
      run,
      configuration: projection.projectionFile,
      versionOneProjection: projection,
      projectionStatusOf: () => ({
        outcome: "ok",
        value: { projection: "current", projectionFile: projection.projectionFile, slices: [] },
      }),
    }),
  project: (run) => Promise.resolve(projectedFilesOf({ ...request, run })),
  conform: (conform) =>
    conformedNamedCases({
      binding: conform.binding,
      cases: conform.cases,
      path: request.ports.path,
      eslint: request.ports.eslint,
      modules: request.ports.modules,
    }),
});

export const createChecksRunner = (platform: EslintPlatformPorts): EslintChecksRunner =>
  checksRunnerOver({
    platform,
    ports: {
      repositoryAt: ({ repoRoot }) => checksRepositoryOver({ ...platform, repoRoot }),
      coreInstall: ({ installRoot }) => coreInstallOf({ ...platform, installRoot }),
      modules: platform.modules,
      path: platform.path,
      eslint: platform.eslint,
    },
  });

export const bindEslintChecksModule = (request: {
  readonly runner: Promise<Result<EslintChecksRunner, RunnerFailure>>;
  readonly projectedKinds: readonly NativeException["kind"][];
}) => {
  const measureVersionOne: EslintChecksRunner["measureVersionOne"] = (measurement) =>
    request.runner.then((built) =>
      built.outcome === "failed" ? built : built.value.measureVersionOne(measurement),
    );
  return {
    namedChecksRunner: toolchainBoundNamedChecksRunner({
      fileScope: "typescript",
      toolchain: request.runner,
      projectedKinds: request.projectedKinds,
      runnerOf: (loaded) => loaded,
    }),
    measureVersionOne,
  };
};

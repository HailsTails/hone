import { z } from "zod";

import type {
  EngineCheck,
  NamedEngineRunRequest,
  NamedEslintRunRequest,
} from "../../../../../application/ports/engine/engine-run.ts";
import { compareCodeUnits } from "../../../../../domain/code-unit-order.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import {
  type CheckAddressText,
  mapTextToCheckNames,
} from "../../../../../domain/language-layer/check-address-text.ts";
import {
  type AnsweredByPlace,
  answeredByPlaceOf,
} from "../../../../../domain/records/answering/records-by-place.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { exclusionOf } from "../../../../../domain/repository/exclusion.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import { createRuleSetFacts } from "../../../../../domain/rule-set/rule-set-facts.ts";
import type {
  ProjectedFile,
  ProjectionEntry,
} from "../../../../../domain/runner/checks-run-report.ts";
import type {
  ChecksProjectionProblem,
  ChecksSliceProblem,
} from "../../../../../domain/runner/checks-run-report.ts";
import {
  mapFailureToFailures,
  type RunnerFailure,
  type RunnerFailures,
} from "../../../../../domain/runner/runner-failure.ts";
import type { ProjectionState } from "../../../../../domain/runner/runner-result-types.ts";
import type { EslintConfigLookup } from "../../../../../domain/settings/eslint-config-lookup.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import {
  SETTINGS_FILE_NAME,
  type SettingsFileName,
} from "../../../../../domain/settings/settings-file.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import type {
  NamedChecksRunner,
  ChecksRunProjection,
  NamedChecksRunReport,
  ProjectedRunMeasurement,
  ProjectedRunNames,
} from "../../../protocol/checks/checks-runner-types.ts";
import {
  answeredWithin,
  type ChecksSlice,
  type ChecksSlices,
  createDeclarationPath,
  mapSliceToRootSpecifier,
  createChecksSlices,
} from "../config-roots/checks-slices.ts";
import {
  configLookupDeclaring,
  folderConfigurationOf,
  teamConfigLookupFor,
} from "../config-roots/config-lookup.ts";
import { cachedGoverningIgnores } from "../config-roots/governing-config.ts";
import { findLeftOverProjectionFiles } from "../config-roots/projection-removals.ts";
import {
  createNestedConfigurationFolders,
  createUnprojectedFolders,
} from "../config-roots/projection-slices.ts";
import { parsedPluginOf, pieceInvalid, runConformOnChecks } from "../conformance/eslint-conform.ts";
import {
  CHECKS_PLUGIN_NAMESPACE,
  checkRuleIdOf,
  eslintRuleIdsOf,
} from "../hone-plugin/check-rule-id.ts";
import type { ChecksPlugin } from "../hone-plugin/checks-plugin.ts";
import {
  honePluginAt,
  mapBindingsToEditionFor,
  honePluginFailureText,
  mapSelectionToReusedRules,
} from "../hone-plugin/hone-plugin.ts";
import { createNamedLintedFindings } from "../lint-findings/checks-lint-findings.ts";
import {
  MISNAMED_DISABLE_RULE,
  MISNAMED_DISABLE_RULE_ID,
  createMisnamedDisableRule,
} from "../lint-findings/misnamed-disable-rule.ts";
import {
  queriedFiles,
  createNamedQueryExceptions,
  createProjectionEffect,
  mapProjectionToJudgedMiss,
  type ProjectionRequest,
  type QueriedFiles,
} from "../native-exceptions/checks-queried-files.ts";
import { readTrackedNamedExceptions } from "../native-exceptions/checks-tracked-exceptions.ts";
import type { ProjectionMiss } from "../native-exceptions/projection-miss.ts";
import { scriptOptionJudge } from "../native-exceptions/script-option-effect.ts";
import { createEslintBindings, type EslintBinding } from "../pieces/eslint-binding.ts";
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
import { mapReusedRuleFailureToText } from "../pieces/reused-rule-failure-text.ts";
import type { PieceRule, ReusedRulePort } from "../pieces/reused-rule-port.ts";
import {
  createChecksModuleText,
  createChecksProjectionText,
  mapChecksProjectionOutputsToTypedFiles,
  type ProjectedCheck,
  type ProjectedPlugin,
} from "../projection/checks-projection.ts";
import { type CoreInstall, coreInstallOf } from "../projection/core-install.ts";
import {
  checksPluginImportOf,
  createProjectedNamedChecks,
  mapProjectedChecksToReusedSources,
  mapProjectionFailureToRunnerFailure,
} from "../projection/projected-checks.ts";
import {
  type ChecksProjectionOutputs,
  type EslintProjectionFiles,
  mapKindToChecksProjectionOutputs,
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
import type { ChecksRunFailure, SelectedNamedCheck, VersionOneRuleId } from "./checks-run-types.ts";
import { createSelectedNamedChecks } from "./checks-selection.ts";
import {
  createIncludeProjectionInstructions,
  createUnconfiguredSliceInstructions,
} from "./projection-instructions.ts";

type Outcome<Value> = Result<Value, ChecksRunFailure>;

type MeasuredRun = Result<ProjectedRunMeasurement, RunnerFailures>;

export type EslintChecksRunner = NamedChecksRunner<NamedEslintRunRequest>;

const measurementOf = (request: {
  readonly result: Outcome<NamedChecksRunReport>;
  readonly unappliedSlices?: readonly RepoPath[];
}): MeasuredRun =>
  request.result.outcome === "failed"
    ? mapFailureToFailures(request.result)
    : {
        outcome: "ok",
        value: { report: request.result.value, unappliedSlices: request.unappliedSlices ?? [] },
      };

const NO_PROJECTION_REACH: ProjectionReach = {
  nestedConfigurations: [],
  unprojectedFolders: [],
};
const NO_FINDINGS = {
  hits: [],
  nativeExceptions: [],
  measured: [],
  inapplicable: [],
  misnamedRuleIds: [],
};

const reportAs = (request: {
  readonly projection: ChecksRunProjection;
  readonly slices: readonly ChecksProjectionProblem[];
}): Outcome<NamedChecksRunReport> => ({
  outcome: "ok",
  value: {
    ...NO_FINDINGS,
    unprojectedFolders: [],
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

const toolChecksOf = (request: {
  readonly run: Pick<NamedEngineRunRequest, "checks">;
}): readonly EngineCheck[] =>
  (request.run.checks ?? []).filter(
    ({ symptom }) => createRuleSetFacts(symptom).checks === "built-in",
  );

const mapBindingsToVersionOneRuleIds = (request: {
  readonly eslintBindings: readonly EslintBinding[];
}): readonly VersionOneRuleId[] => {
  const namesByOldRule = Map.groupBy(
    request.eslintBindings.flatMap(({ binding, settings }) => {
      const names = mapTextToCheckNames({ text: binding.address });
      if (names === undefined) return [];
      const { pluginNamespace, rule } = settings;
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

const createRunSlices = (request: {
  readonly run: NamedEngineRunRequest;
  readonly lookup: EslintConfigLookup;
  readonly configuration: RepoPath;
}): ChecksSlices =>
  createChecksSlices({
    trackedPaths: request.run.trackedPaths,
    declared: request.run.declaredConfigRoots,
    lookup: request.lookup,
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
        [MISNAMED_DISABLE_RULE]: createMisnamedDisableRule({ checkRuleIds: request.checkRuleIds }),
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
  readonly projected: readonly ProjectedCheck[];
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
    reusedRulesFor: mapSelectionToReusedRules({
      selectedRuleIds: new Set(request.projected.map(({ ruleId }) => ruleId)),
      reusedRules: request.reusedRules,
    }),
    editionFor: mapBindingsToEditionFor({ bindings: request.run.bindings }),
  });
  return plugin.outcome === "failed"
    ? toolFailed({ detail: honePluginFailureText({ failure: plugin.error }) })
    : loadedPlugin({ plugin: plugin.value, checkRuleIds: request.checkRuleIds });
};

type PluginSource = NonNullable<ProjectedCheck["plugin"]>;

type ModuleSource = Extract<PluginSource, { readonly module: string }>;

type ReusedSource = Extract<PluginSource, { readonly reuses: unknown }>;

const createPluginSources = (request: {
  readonly projected: readonly ProjectedCheck[];
  readonly mapSourceToKey: (plugin: PluginSource) => string;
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
      mapSourceToKey: request.mapSourceToKey,
    }).toSorted((left, right) =>
      compareCodeUnits({ left: left.namespace, right: right.namespace }),
    ),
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
        ? pieceInvalid({
            pieceRoot: plugin.pieceRoot,
            detail: mapReusedRuleFailureToText({ failure: reused.error }),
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

const readExternalPlugins = async (request: {
  readonly projected: readonly ProjectedCheck[];
  readonly platform: EslintPlatformPorts;
  readonly ports: ChecksRunnerPorts;
  readonly reusedRules: ReusedRulePort;
}): Promise<Result<readonly (readonly [string, LoadedEslintPlugin])[], RunnerFailure>> => {
  const sources = createPluginSources({
    ...request,
    mapSourceToKey: (plugin) =>
      "reuses" in plugin ? plugin.pieceRoot : modulePathOf({ ...request, plugin }),
  });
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
  readonly projectionFiles: EslintProjectionFiles;
  readonly slices: ChecksSlices;
};

type ExpectedFiles = {
  readonly root: ProjectedFile;
  readonly checks: ProjectedFile;
  readonly packages: readonly ProjectedFile[];
  readonly declarations: readonly ProjectedFile[];
};

export type ProjectionStatus = {
  readonly projection: GeneratedState;
  readonly projectionFile: RepoPath;
  readonly slices: readonly ChecksProjectionProblem[];
};

const reportProjection = (request: {
  readonly projection: ProjectionState;
  readonly projectionFile: RepoPath;
  readonly judged: ProjectionMiss | undefined;
}): ChecksRunProjection => {
  const { projection, projectionFile } = request;
  switch (projection) {
    case "current":
      return { projection };
    case "not-included":
      return {
        projection,
        projectionFile,
        recovery: {
          kind: "engine-instructions",
          detail: createIncludeProjectionInstructions({
            file: projectionFile,
            judged: request.judged,
          }),
        },
      };
    case "missing":
    case "out-of-date":
      return { projection, projectionFile };
  }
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
  const sources = createPluginSources({
    ...request,
    mapSourceToKey: (plugin) => pluginOriginOf({ ...request, plugin }),
  });
  if (sources.outcome === "failed") return sources;
  return gatheredOutcomes({
    outcomes: sources.value.map((plugin) => createProjectedPlugin({ ...request, plugin })),
  });
};

const createChecksTypedFiles = (request: {
  readonly outputs: ChecksProjectionOutputs;
  readonly slices: ChecksSlices;
}): readonly RepoPath[] => {
  const typedFiles = mapChecksProjectionOutputsToTypedFiles({ outputs: request.outputs });
  return [
    typedFiles.configuration,
    typedFiles.checks,
    ...request.slices.packages.map((slice) =>
      createDeclarationPath({ slice, declaration: typedFiles.configuration }),
    ),
  ];
};

const createExpectedChecks = (
  request: SliceRequest & { readonly outputs: ChecksProjectionOutputs },
): Result<ProjectedFile, RunnerFailure> => {
  const { installRoot, repoRoot } = request.run;
  const install = request.ports.coreInstall({ installRoot });
  if (install.outcome === "failed") return install;
  const importingRequest = {
    path: request.ports.path,
    importingDirectory: repoRoot,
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
    return toolFailed({ detail: `the Hone plugin cannot be imported from ${repoRoot}` });
  }
  const namespacePluginImport = createNamespacePluginImport(importingRequest);
  if (namespacePluginImport.placement !== "importable") {
    return toolFailed({ detail: `the namespace plugin cannot be imported from ${repoRoot}` });
  }
  return {
    outcome: "ok",
    value: {
      kind: "write",
      file: request.outputs.checks,
      text: createChecksModuleText({
        kind: request.run.projectionKind,
        typedFiles: createChecksTypedFiles(request),
        pluginImport: pluginImport.specifier,
        namespacePluginImport: namespacePluginImport.specifier,
        plugins: plugins.value,
        checks: request.projected,
      }),
    },
  };
};

const createExpectedSlice = (request: {
  readonly run: NamedEslintRunRequest;
  readonly projected: readonly ProjectedCheck[];
  readonly outputs: ChecksProjectionOutputs;
  readonly slices: ChecksSlices;
  readonly slice: ChecksSlice;
}): ProjectedFile => ({
  kind: "write",
  file: request.slice.file,
  text: createChecksProjectionText({
    kind: request.run.projectionKind,
    checksImport: mapSliceToRootSpecifier({
      slice: request.slice,
      name: request.outputs.checksImport,
    }),
    typedFiles: createChecksTypedFiles(request),
    testFiles: request.run.testFiles,
    sliceDirectory: request.slice.directory,
    checks: request.projected,
    answered: answeredWithin({ answered: request.run.answered, slice: request.slice }),
  }),
});

const buildExpectedDeclarations = (request: {
  readonly slices: ChecksSlices;
  readonly outputs: ChecksProjectionOutputs;
  readonly boundary: EslintMajorBoundary;
}): readonly ProjectedFile[] => {
  if (request.outputs.kind === "ts") {
    return [];
  }
  const { declaration, checksDeclaration } = request.outputs;
  const { declarationText } = request.boundary;
  const createDeclaration = (slice: ChecksSlice): ProjectedFile => ({
    kind: "write",
    file: createDeclarationPath({ slice, declaration }),
    text: declarationText,
  });
  return [
    createDeclaration(request.slices.root),
    { kind: "write", file: checksDeclaration, text: declarationText },
    ...request.slices.packages.map(createDeclaration),
  ];
};

const createExpectedFiles = (request: SliceRequest): Result<ExpectedFiles, RunnerFailure> => {
  const outputs = mapKindToChecksProjectionOutputs({
    kind: request.run.projectionKind,
    files: request.projectionFiles,
  });
  const checks = createExpectedChecks({ ...request, outputs });
  return checks.outcome === "failed"
    ? checks
    : {
        outcome: "ok",
        value: {
          root: createExpectedSlice({ ...request, outputs, slice: request.slices.root }),
          checks: checks.value,
          packages: request.slices.packages.map((slice) =>
            createExpectedSlice({ ...request, outputs, slice }),
          ),
          declarations: buildExpectedDeclarations({
            slices: request.slices,
            outputs,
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

const readCurrentProjectionStatus = (
  request: ProjectionStatusRequest,
): Result<ProjectionStatus, RunnerFailure> => {
  const expected = createExpectedFiles(request);
  if (expected.outcome === "failed") {
    return expected;
  }
  const { root, checks, packages, declarations } = expected.value;
  const repository = request.ports.repositoryAt({ repoRoot: request.run.repoRoot });
  const states = repository.projectionFiles.currentOf({
    files: [root, checks, ...packages, ...declarations].map(({ file }) => file),
  });
  if (states.outcome === "failed") {
    return states;
  }
  const rootState = sliceStateOf({ states: states.value, expected: root });
  if (rootState.outcome === "failed") {
    return rootState;
  }
  const problems = gatheredOutcomes({
    outcomes: [checks, ...packages, ...declarations].map((file) =>
      packageProblemOf({ states: states.value, expected: file }),
    ),
  });
  if (problems.outcome === "failed") return problems;
  const removals = findLeftOverProjectionFiles({
    ...request.platform,
    ...request.run,
    projectionFiles: request.projectionFiles,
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

const listUnconfiguredSlices = (request: {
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
      ? [
          {
            file: slice.file,
            state: "unconfigured",
            recovery: {
              kind: "engine-instructions",
              detail: createUnconfiguredSliceInstructions({ slice: slice.file }),
              afterwards: "check",
            },
          },
        ]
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
  "hits" | "nativeExceptions" | "measured" | "inapplicable" | "misnamedRuleIds"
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
            outcome: createNamedLintedFindings({
              linted: file,
              path: ports.path,
              repoRoot: run.repoRoot,
              sourceLines: repository.sourceLines,
              selected: request.selected,
              testFiles: run.testFiles,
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
  return readTrackedNamedExceptions({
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

const createLintedReport = async (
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
            ...createNamedQueryExceptions({
              selected: request.projectionSelected,
              answeredByPlace: request.answeredByPlace,
              queried: request.queried,
              testFiles: request.run.testFiles,
            }),
            ...findings.value.flatMap((found) => found.nativeExceptions),
            ...tracked.value,
          ],
          measured: findings.value.flatMap((found) => found.measured),
          inapplicable: findings.value.flatMap((found) => found.inapplicable),
          unprojectedFolders: [],
          ...reportProjection({ ...request.status, judged: undefined }),
          slices: request.status.slices,
          misnamedRuleIds: findings.value.flatMap((found) => found.misnamedRuleIds),
        },
      };
};

const projectionWhenNotInEffect = (request: {
  readonly status: ProjectionStatus;
}): ProjectionState =>
  request.status.projection === "current" &&
  request.status.slices.every(
    (slice) => slice.state !== "out-of-date" && slice.state !== "left-over",
  )
    ? "not-included"
    : request.status.projection;

const createUnappliedPackageSlices = (request: {
  readonly answeredByPlace: AnsweredByPlace;
  readonly packageFiles: readonly RepoPath[];
  readonly selected: readonly SelectedNamedCheck[];
  readonly queried: QueriedFiles;
  readonly testFiles: TestFiles;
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
    return createProjectionEffect({
      selected: request.selected,
      answeredByPlace: request.answeredByPlace,
      queried: { checked, ignored: [] },
      testFiles: request.testFiles,
    }) === "not-in-effect"
      ? [file]
      : [];
  });
};

type ProjectionReach = Pick<NamedChecksRunReport, "unprojectedFolders"> & {
  readonly nestedConfigurations: readonly RepoPath[];
};

type ProjectionReachRequest = {
  readonly trackedPaths: readonly RepoPath[];
  readonly files: readonly RepoPath[];
  readonly settingsFile: SettingsFileName;
  readonly lookup: EslintConfigLookup;
  readonly selected: readonly SelectedNamedCheck[];
  readonly answeredByPlace: AnsweredByPlace;
  readonly queried: QueriedFiles;
  readonly testFiles: TestFiles;
};

type ProjectionReachRead = (request: ProjectionReachRequest) => ProjectionReach;

const createProjectionReach: ProjectionReachRead = (request) => {
  if (request.lookup === "repository-root") return NO_PROJECTION_REACH;
  const nestedConfigurations = createNestedConfigurationFolders(request).filter((folder) => {
    const checked = request.queried.checked.filter(
      ({ file }) => exclusionOf({ path: file, excluded: [folder] }) === "excluded",
    );
    return (
      checked.length > 0 &&
      createProjectionEffect({ ...request, queried: { checked, ignored: [] } }) === "not-in-effect"
    );
  });
  const unprojectedFolders = createUnprojectedFolders(request);
  return { nestedConfigurations, unprojectedFolders };
};

type QueriedRunRequest = Omit<
  LintRequest,
  "queried" | "query" | "projectionSelected" | "answeredByPlace"
> & {
  readonly platform: EslintPlatformPorts;
  readonly status: ProjectionStatus;
  readonly lookup: EslintConfigLookup;
  readonly names: ProjectedRunNames;
  readonly readProjectionReach: ProjectionReachRead;
};

const queryFiles = (
  request: Pick<QueriedRunRequest, "run" | "ports" | "names" | "status"> &
    Pick<LintRequest, "query" | "projectionSelected">,
): Promise<Outcome<QueriedFiles>> =>
  queriedFiles({
    query: request.query,
    files: request.run.files,
    ruleIds: request.projectionSelected.map((entry) => entry.ruleId),
    location: {
      path: request.ports.path,
      repoRoot: request.run.repoRoot,
      governingIgnoreOf: cachedGoverningIgnores({ eslint: request.ports.eslint }),
      names: {
        settingsFile: request.names.settingsFile,
        projectionFile: request.status.projectionFile,
      },
    },
  });

const restrictReportToReach = (request: {
  readonly report: NamedChecksRunReport;
  readonly reach: ProjectionReach;
}): NamedChecksRunReport => {
  const withoutParentProjection = request.reach.unprojectedFolders.map(({ folder }) => folder);
  return {
    ...request.report,
    unprojectedFolders: request.reach.unprojectedFolders,
    nativeExceptions: request.report.nativeExceptions.filter(
      (exception) =>
        exception.kind !== "config-override" ||
        exclusionOf({ path: exception.file, excluded: withoutParentProjection }) === "checked",
    ),
  };
};

const createJudgedReport = async (
  request: QueriedRunRequest & {
    readonly inspected: ProjectionRequest;
    readonly lint: LintRequest & { readonly status: ProjectionStatus };
  },
): Promise<Outcome<NamedChecksRunReport>> => {
  const judged = mapProjectionToJudgedMiss(request.inspected);
  return judged === undefined
    ? createLintedReport(request.lint)
    : reportAs({
        projection: reportProjection({
          ...request.status,
          projection: projectionWhenNotInEffect(request),
          judged,
        }),
        slices: request.status.slices,
      });
};

const createQueriedRun = async (request: QueriedRunRequest): Promise<MeasuredRun> => {
  const { settingsFile } = request.names;
  const query = queryInstanceOf({ ...request, settingsFile });
  if (query.outcome === "failed") {
    return mapFailureToFailures(query);
  }
  const projectionSelected = request.selected.map((entry) => ({
    ...entry,
    ruleId: request.names.ruleIds.get(entry.address) ?? entry.ruleId,
  }));
  const queried = await queryFiles({ ...request, query: query.value, projectionSelected });
  if (queried.outcome === "failed") {
    return mapFailureToFailures(queried);
  }
  const inspected = {
    selected: projectionSelected,
    answeredByPlace: answeredByPlaceOf({ answered: request.run.answered }),
    queried: queried.value,
    testFiles: request.run.testFiles,
  };
  const report = await createJudgedReport({
    ...request,
    inspected,
    lint: {
      ...request,
      projectionSelected,
      answeredByPlace: inspected.answeredByPlace,
      query: query.value,
      queried: queried.value,
    },
  });
  if (report.outcome === "failed") return mapFailureToFailures(report);
  const reach = request.readProjectionReach({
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
            ? {
                ...report.value,
                ...reportProjection({
                  projection: "not-included",
                  projectionFile: request.status.projectionFile,
                  judged: undefined,
                }),
              }
            : report.value,
        reach,
      }),
    },
    unappliedSlices: createUnappliedPackageSlices({
      ...inspected,
      packageFiles: request.names.packageFiles,
    }),
  });
};

export type ProjectionStatusRead = (
  request: Pick<SliceRequest, "projected" | "slices">,
) => Result<ProjectionStatus, RunnerFailure>;

type ProjectedRunRequest = {
  readonly run: NamedEngineRunRequest;
  readonly ports: ChecksRunnerPorts;
  readonly platform: EslintPlatformPorts;
  readonly names: ProjectedRunNames;
  readonly projectionStatusOf: ProjectionStatusRead;
  readonly readProjectionReach: ProjectionReachRead;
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
          slices: [...written.value.slices, ...listUnconfiguredSlices(request)],
        },
      };
};

const loadPlugins = async (
  request: Pick<ProjectedRunRequest, "run" | "ports" | "platform"> & {
    readonly projected: readonly ProjectedCheck[];
    readonly checkRuleIds: readonly string[];
  },
): Promise<Result<LintRequest["plugins"], RunnerFailures>> => {
  const reusedRules = await request.ports.eslint.reusedRuleSources.read({
    sources: mapProjectedChecksToReusedSources({ projected: request.projected }),
  });
  if (reusedRules.outcome === "failed") return reusedRules;
  const plugin = await builtPlugin({ ...request, reusedRules: reusedRules.value });
  if (plugin.outcome === "failed") return mapFailureToFailures(plugin);
  const external = await readExternalPlugins({ ...request, reusedRules: reusedRules.value });
  return external.outcome === "failed"
    ? mapFailureToFailures(external)
    : {
        outcome: "ok",
        value: {
          [CHECKS_PLUGIN_NAMESPACE]: plugin.value,
          ...Object.fromEntries(external.value),
        },
      };
};

const projectedRun = async (request: ProjectedRunRequest): Promise<MeasuredRun> => {
  const { run } = request;
  const checks = run.checks ?? [];
  const eslintBindings = createEslintBindings(run);
  if (eslintBindings.outcome === "failed") {
    return {
      outcome: "failed",
      error: [mapProjectionFailureToRunnerFailure({ failure: eslintBindings.error })],
    };
  }
  const projected = createProjectedNamedChecks({ checks, eslintBindings: eslintBindings.value });
  if (projected.outcome === "failed") {
    return {
      outcome: "failed",
      error: [mapProjectionFailureToRunnerFailure({ failure: projected.error })],
    };
  }
  const selected = createSelectedNamedChecks({ checks, projected: projected.value });
  if (selected.outcome === "failed" || selected.value.length === 0) {
    return selected.outcome === "failed"
      ? mapFailureToFailures(selected)
      : measurementOf({ result: reportAs({ projection: { projection: "current" }, slices: [] }) });
  }
  const lookup = lookupOf(request);
  const slices = createRunSlices({ run, lookup, configuration: request.names.configuration });
  const read = readProjectionStatus({ ...request, projected: projected.value, slices });
  if (read.outcome === "failed") {
    return mapFailureToFailures(read);
  }
  const status = read.value;
  if (status.projection === "missing" || status.slices.some((slice) => slice.state === "missing")) {
    return measurementOf({
      result: reportAs({
        ...status,
        projection: reportProjection({ ...status, judged: undefined }),
      }),
    });
  }
  const checkRuleIds = [
    ...eslintRuleIdsOf({ checks: toolChecksOf({ run }) }),
    ...selected.value.map(({ ruleId }) => ruleId),
  ];
  const plugins = await loadPlugins({ ...request, projected: projected.value, checkRuleIds });
  if (plugins.outcome === "failed") return plugins;
  return createQueriedRun({
    ...request,
    run,
    selected: selected.value,
    checkRuleIds,
    plugins: plugins.value,
    versionOneRuleIds: mapBindingsToVersionOneRuleIds({ eslintBindings: eslintBindings.value }),
    status,
    lookup,
  });
};

const createProjectedFiles = (request: {
  readonly run: NamedEslintRunRequest;
  readonly ports: ChecksRunnerPorts;
  readonly platform: EslintPlatformPorts;
  readonly projectionFiles: EslintProjectionFiles;
}): Outcome<readonly ProjectionEntry[]> => {
  const eslintBindings = createEslintBindings(request.run);
  if (eslintBindings.outcome === "failed") {
    return {
      outcome: "failed",
      error: mapProjectionFailureToRunnerFailure({ failure: eslintBindings.error }),
    };
  }
  const projected = createProjectedNamedChecks({
    checks: request.run.checks ?? [],
    eslintBindings: eslintBindings.value,
  });
  if (projected.outcome === "failed") {
    return {
      outcome: "failed",
      error: mapProjectionFailureToRunnerFailure({ failure: projected.error }),
    };
  }
  const selected = createSelectedNamedChecks({
    checks: request.run.checks ?? [],
    projected: projected.value,
  });
  if (selected.outcome === "failed" || selected.value.length === 0) {
    return selected.outcome === "failed" ? selected : { outcome: "ok", value: [] };
  }
  const slices = createRunSlices({
    run: request.run,
    lookup: lookupOf(request),
    configuration: mapKindToChecksProjectionOutputs({
      kind: request.run.projectionKind,
      files: request.projectionFiles,
    }).configuration,
  });
  const expected = createExpectedFiles({ ...request, projected: projected.value, slices });
  if (expected.outcome === "failed") return expected;
  const { root, checks, packages, declarations } = expected.value;
  const removals = findLeftOverProjectionFiles({
    ...request.platform,
    ...request.run,
    projectionFiles: request.projectionFiles,
    slices,
  }).map((file): ProjectionEntry => ({ kind: "remove", file }));
  return { outcome: "ok", value: [root, checks, ...packages, ...declarations, ...removals] };
};

type ChecksRunnerRequest = {
  readonly ports: ChecksRunnerPorts;
  readonly platform: EslintPlatformPorts;
  readonly projectionFiles: EslintProjectionFiles;
};

export const runNamedConfiguration = (
  request: ChecksRunnerRequest & Pick<ProjectedRunRequest, "run" | "names">,
): Promise<MeasuredRun> =>
  projectedRun({
    ...request,
    projectionStatusOf: () => ({
      outcome: "ok",
      value: { projection: "current", projectionFile: request.names.configuration, slices: [] },
    }),
    readProjectionReach: createProjectionReach,
  });

const NO_RULE_IDS: ReadonlyMap<CheckAddressText, string> = new Map();

export const createRequestChecksRunner = (request: ChecksRunnerRequest): EslintChecksRunner => ({
  run: async (run) => {
    const measured = await projectedRun({
      ...request,
      run,
      names: {
        settingsFile: SETTINGS_FILE_NAME,
        configuration: mapKindToChecksProjectionOutputs({
          kind: run.projectionKind,
          files: request.projectionFiles,
        }).configuration,
        ruleIds: NO_RULE_IDS,
        packageFiles: [],
      },
      projectionStatusOf: (status) => readCurrentProjectionStatus({ ...request, ...status, run }),
      readProjectionReach: () => NO_PROJECTION_REACH,
    });
    return measured.outcome === "failed"
      ? measured
      : { outcome: "ok", value: measured.value.report };
  },
  project: (run) =>
    Promise.resolve(mapFailureToFailures(createProjectedFiles({ ...request, run }))),
  conform: (conform) =>
    runConformOnChecks({
      bindings: conform.bindings,
      cases: conform.cases,
      path: request.ports.path,
      eslint: request.ports.eslint,
      modules: request.ports.modules,
    }),
});

export const createChecksRunnerPorts = (platform: EslintPlatformPorts): ChecksRunnerPorts => ({
  repositoryAt: ({ repoRoot }) => checksRepositoryOver({ ...platform, repoRoot }),
  coreInstall: ({ installRoot }) => coreInstallOf({ ...platform, installRoot }),
  modules: platform.modules,
  path: platform.path,
  eslint: platform.eslint,
});

import type { ProjectionRequest } from "../../../../../application/ports/engine/runner-module.ts";
import type { FileRemovalPort } from "../../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type {
  VersionOneProjectionFile,
  VersionOneProjectionPort,
} from "../../../../../application/ports/upgrade/version-one-projection-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../../../domain/repository/absolute-path.ts";
import { createAbsolutePath } from "../../../../../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  clauseAddressText,
  sameClauseAddress,
} from "../../../../../domain/rule-set/clause-address.ts";
import type { SliceProblem } from "../../../../../domain/runner/mechanism-run.ts";
import type { RunnerClause } from "../../../../../domain/runner/runner-module-types.ts";
import type {
  Hit,
  MeasuredPair,
  NativeException,
  ProjectionWrite,
} from "../../../../../domain/runner/runner-result-types.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { VERSION_ONE_SETTINGS_FILE_NAME } from "../../../../../domain/settings/settings-file.ts";
import type {
  EmbeddedRunReport,
  ReturnedEmbeddedRunReport,
} from "../../../protocol/embedded/embedded-run-report-schema.ts";
import type {
  EmbeddedRunner,
  EmbeddedRunRequest,
} from "../../../protocol/embedded/embedded-runner-module-schema.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { mappedOutcome } from "../checks-outcomes.ts";
import type { ChecksRunnerPorts, EslintPlatformPorts } from "../checks-runner/checks-ports.ts";
import type { ConfigLookup } from "../config-roots/config-lookup.ts";
import { cachedGoverningIgnores } from "../config-roots/governing-config.ts";
import {
  type ConfigRoot,
  configRootsOf,
  governingPackageOf,
  packageFoldersOf,
  nestedConfigurationFoldersOf,
  unprojectedFoldersOf,
  mapRootToSlicePath,
} from "../config-roots/projection-slices.ts";
import {
  createNamespaceImports,
  createNamespacePluginSpecifier,
  listPackageSliceProblems,
  type ProjectionClause,
  type SliceOrigin,
  slicedProjectionWrites,
  sliceTextOf,
} from "../config-roots/sliced-projection.ts";
import {
  type ConfiguredClause,
  conformedCases,
  configuredClause,
  type LoadedClause,
  mapPieceSourceToKey,
  type Outcome,
  type ParsedPlugin,
  type PieceSource,
  parsedPluginOf,
  pieceInvalid,
  pluginOf,
} from "../conformance/eslint-conform.ts";
import { measuredOn, parseableFile } from "../lint-findings/checks-lint-findings.ts";
import { hitsCutFrom, mapMessagesToReading } from "../lint-findings/lint-hits.ts";
import { type LinesReader, sourceLinesFor } from "../lint-findings/source-lines.ts";
import {
  type ConfigLocation,
  queriedFiles,
  type QueriedFiles,
} from "../native-exceptions/checks-queried-files.ts";
import {
  allOffIn,
  type CheckedFile,
  enabledEverywhere,
  ignoreExceptionsOf,
  overrideExceptionsOf,
  type ProjectionEffect,
  type RuleTarget,
} from "../native-exceptions/checks-rule-effects.ts";
import { trackedExceptionsOfRules } from "../native-exceptions/checks-tracked-exceptions.ts";
import type { SelectedRule } from "../native-exceptions/package-script-scanner.ts";
import { scriptOptionJudge } from "../native-exceptions/script-option-effect.ts";
import { readLegacyEslintCheckOptions } from "../pieces/check-options.ts";
import type { LoadedEslintPlugin } from "../pieces/eslint-plugin-schema.ts";
import { mergeNamespacePlugins } from "../pieces/namespace-plugin.ts";
import {
  findRepeatedRule,
  mapRulesToNamespaceSources,
  type NamespacedRule,
} from "../pieces/namespace-sources.ts";
import { mapPiecePluginFailureToText } from "../pieces/piece-plugin.ts";
import { mapPieceSettingsToReusedSources } from "../pieces/requested-sources.ts";
import type { PieceRule, ReusedRulePort } from "../pieces/reused-rule-port.ts";
import { type CoreInstall, coreInstallOf } from "../projection/core-install.ts";
import { projectionHolding } from "../projection/projection-holding.ts";
import { projectionStateAt } from "../projection/projection-states.ts";
import {
  type CurrentProjection,
  type ProjectionFiles,
  pluginImportOf,
  projectionState,
} from "../projection/projection.ts";
import {
  findVersionOneImports,
  mapVersionOneImportsToVersionTwo,
} from "../projection/version-one-imports.ts";
import type {
  EslintPort,
  GovernedRule,
  LintedFile,
  QueryInstance,
} from "../toolchain/eslint-instance.ts";
import { type EslintRepository, eslintRepositoryOver } from "./eslint-repository.ts";

export type EslintRunnerPorts = Omit<ChecksRunnerPorts, "repositoryAt"> & {
  readonly projectionFile: RepoPath;
  readonly repositoryAt: (request: { readonly repoRoot: AbsolutePath }) => EslintRepository;
};

type EslintRunReport = ReturnedEmbeddedRunReport & Required<Pick<EmbeddedRunReport, "measured">>;

type SelectedClause = LoadedClause<ConfiguredClause>;

type ProjectionStatus = {
  readonly projection: "current" | "out-of-date";
  readonly slices: readonly SliceProblem[];
};

type SliceSource = {
  readonly projectionFile: RepoPath;
  readonly clauses: readonly ProjectionClause[];
  readonly records: readonly ExceptionRecord[];
  readonly origin: SliceOrigin;
};

type SharedPlugin = {
  readonly configured: ConfiguredClause;
  readonly parsed: Promise<ParsedPlugin>;
};

type ImportOrigin = {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly install: CoreInstall;
};

const importableClause = (request: {
  readonly configured: ConfiguredClause;
  readonly path: PathPort;
  readonly origin: ImportOrigin;
}): Outcome<ConfiguredClause> => {
  const { settings } = request.configured;
  if (settings.reuses !== undefined) {
    return { outcome: "ok", value: request.configured };
  }
  const pluginImport = pluginImportOf({
    path: request.path,
    importingDirectory: request.origin.repoRoot,
    install: request.origin.install,
    pieceRoot: request.configured.clause.pieceRoot,
    pluginModule: settings.pluginModule,
  });
  if (pluginImport.placement === "piece-on-another-root") {
    return pieceInvalid({
      pieceRoot: request.configured.clause.pieceRoot,
      detail:
        "the piece is on a different root from the repository, so the committed projection cannot import it by a relative path",
    });
  }
  return { outcome: "ok", value: request.configured };
};

const importableConfiguredClause = (request: {
  readonly clause: RunnerClause;
  readonly path: PathPort;
  readonly origin: ImportOrigin;
}): Outcome<ConfiguredClause> => {
  const configured = configuredClause({ clause: request.clause, path: request.path });
  if (configured.outcome === "failed") {
    return configured;
  }
  return importableClause({
    configured: configured.value,
    path: request.path,
    origin: request.origin,
  });
};

const mapSelectedToNamespacedRules = <Entry extends ConfiguredClause>(request: {
  readonly selected: readonly Entry[];
}): readonly NamespacedRule<Entry>[] =>
  request.selected.map((entry) => ({
    namespace: entry.settings.pluginNamespace,
    rule: entry.settings.rule,
    source: entry,
  }));

const configuredSelection = (request: {
  readonly clauses: readonly RunnerClause[];
  readonly path: PathPort;
  readonly origin: ImportOrigin;
}): Outcome<readonly ConfiguredClause[]> => {
  const configured = gatheredOutcomes({
    outcomes: request.clauses.map((clause) =>
      listedOutcome({
        outcome: importableConfiguredClause({ clause, path: request.path, origin: request.origin }),
      }),
    ),
  });
  if (configured.outcome === "failed") {
    return configured;
  }
  const repeated = findRepeatedRule(mapSelectedToNamespacedRules({ selected: configured.value }));
  return repeated === undefined
    ? configured
    : pieceInvalid({
        pieceRoot: repeated.source.clause.pieceRoot,
        detail: `the rule ${repeated.namespace}/${repeated.rule} is already selected from another piece`,
      });
};

type PluginSources = {
  readonly modules: ModuleLoaderPort;
  readonly reusedRules: ReusedRulePort;
};

const createReusedPlugin = (request: {
  readonly reuses: ReusedRuleSource;
  readonly rules: readonly string[];
  readonly reusedRules: ReusedRulePort;
}): ParsedPlugin => {
  const rules = everyOk({
    entries: request.rules,
    resolve: (rule): Result<readonly [string, PieceRule], { readonly detail: string }> => {
      const reused = request.reusedRules.read({ reuses: request.reuses, rule });
      return reused.outcome === "failed"
        ? {
            outcome: "failed",
            error: { detail: mapPiecePluginFailureToText({ failure: reused.error }) },
          }
        : { outcome: "ok", value: [rule, reused.value] };
    },
  });
  return rules.outcome === "failed"
    ? rules
    : { outcome: "ok", value: { rules: Object.fromEntries(rules.value) } };
};

const parsedPlugin = (
  request: PluginSources & {
    readonly source: PieceSource;
    readonly rules: readonly string[];
  },
): Promise<ParsedPlugin> => {
  const { source } = request;
  switch (source.kind) {
    case "module":
      return request.modules
        .load({ path: source.modulePath })
        .then((loaded) => parsedPluginOf({ loaded }));
    case "reused":
      return Promise.resolve(
        createReusedPlugin({
          reuses: source.reuses,
          rules: request.rules,
          reusedRules: request.reusedRules,
        }),
      );
  }
};

const loadedPlugin = (
  request: PluginSources & { readonly configured: ConfiguredClause },
): Promise<Outcome<LoadedClause<ConfiguredClause>>> =>
  parsedPlugin({
    ...request,
    source: request.configured.source,
    rules: [request.configured.settings.rule],
  }).then((parsed) => pluginOf({ parsed, configured: request.configured }));

const distinctSources = (
  request: PluginSources & { readonly configured: readonly ConfiguredClause[] },
): ReadonlyMap<string, Promise<ParsedPlugin>> =>
  new Map(
    [...Map.groupBy(request.configured, (entry) => mapPieceSourceToKey(entry.source))].flatMap(
      ([key, entries]) => {
        const [first] = entries;
        return first === undefined
          ? []
          : [
              [
                key,
                parsedPlugin({
                  ...request,
                  source: first.source,
                  rules: entries.map((entry) => entry.settings.rule),
                }),
              ],
            ];
      },
    ),
  );

const sharedPlugins = (
  request: PluginSources & { readonly configured: readonly ConfiguredClause[] },
): readonly SharedPlugin[] => {
  const loaded = distinctSources(request);
  return request.configured.flatMap((entry) => {
    const parsed = loaded.get(mapPieceSourceToKey(entry.source));
    return parsed === undefined ? [] : [{ configured: entry, parsed }];
  });
};

const listedSelection = (request: {
  readonly shared: SharedPlugin;
}): Promise<Outcome<readonly SelectedClause[]>> =>
  request.shared.parsed.then((parsed) =>
    listedOutcome({ outcome: pluginOf({ parsed, configured: request.shared.configured }) }),
  );

const selectedClauses = (request: {
  readonly clauses: readonly RunnerClause[];
  readonly path: PathPort;
  readonly origin: ImportOrigin;
  readonly sources: PluginSources;
}): Promise<Outcome<readonly SelectedClause[]>> => {
  const configured = configuredSelection({
    clauses: request.clauses,
    path: request.path,
    origin: request.origin,
  });
  if (configured.outcome === "failed") {
    return Promise.resolve(configured);
  }
  return Promise.all(
    sharedPlugins({ ...request.sources, configured: configured.value }).map((shared) =>
      listedSelection({ shared }),
    ),
  ).then((outcomes) => gatheredOutcomes({ outcomes }));
};

const projectionClausesOf = (request: {
  readonly configured: readonly ConfiguredClause[];
}): readonly ProjectionClause[] =>
  request.configured.map((entry) => ({
    address: entry.clause.address,
    ruleId: entry.ruleId,
    options: readLegacyEslintCheckOptions({
      address: entry.clause.address,
      settings: entry.settings,
      edition: entry.clause.edition,
    }),
    pluginNamespace: entry.settings.pluginNamespace,
    rule: entry.settings.rule,
    source:
      entry.settings.reuses === undefined
        ? {
            kind: "module",
            pieceRoot: entry.clause.pieceRoot,
            pluginModule: entry.settings.pluginModule,
          }
        : { kind: "reused", reuses: entry.settings.reuses },
  }));

const sliceOriginOf = (request: {
  readonly path: PathPort;
  readonly origin: ImportOrigin;
}): SliceOrigin => ({
  path: request.path,
  repoRoot: request.origin.repoRoot,
  installRoot: request.origin.installRoot,
  install: request.origin.install,
});

const listUnconfiguredSlices = (request: {
  readonly projectionFile: RepoPath;
  readonly folderConfiguration: EslintRepository["folderConfiguration"];
  readonly run: EmbeddedRunRequest;
  readonly roots: readonly ConfigRoot[];
}): readonly SliceProblem[] =>
  request.roots.flatMap((root) =>
    root.placement === "package" &&
    request.run.declaredConfigRoots.includes(root.directory) &&
    request.folderConfiguration({ folder: root.directory }) === "unconfigured"
      ? [
          {
            slice: mapRootToSlicePath({ root, projectionFile: request.projectionFile }),
            state: "unconfigured" as const,
          },
        ]
      : [],
  );

const VERSION_ONE_NAMES: ConfigLocation["names"] = {
  settingsFile: "disciplines.json",
  projectionFile: "disciplines.eslint.mjs",
};

const ruleIdsOfRecord = (request: {
  readonly record: ExceptionRecord;
  readonly selected: readonly SelectedClause[];
}): readonly string[] =>
  request.selected
    .filter(
      (entry) =>
        sameClauseAddress({ left: entry.clause.address, right: request.record.clause }) === "same",
    )
    .map((entry) => entry.ruleId);

const governedChecked = (request: {
  readonly record: ExceptionRecord;
  readonly checked: readonly CheckedFile[];
  readonly checkedByFile: ReadonlyMap<string, readonly CheckedFile[]>;
}): readonly CheckedFile[] => {
  const record = request.record;
  if (record.kind === "clause-wide-carve-out") {
    return request.checked;
  }
  return request.checkedByFile.get(record.file) ?? [];
};

const recordEffect = (request: {
  readonly record: ExceptionRecord;
  readonly selected: readonly SelectedClause[];
  readonly checked: readonly CheckedFile[];
  readonly checkedByFile: ReadonlyMap<string, readonly CheckedFile[]>;
}): ProjectionEffect => {
  const ruleIds = ruleIdsOfRecord({ record: request.record, selected: request.selected });
  return governedChecked(request).every((checked) => allOffIn({ checked, ruleIds }) === "in-effect")
    ? "in-effect"
    : "not-in-effect";
};

const exemptingEffect = (request: {
  readonly selected: readonly SelectedClause[];
  readonly records: readonly ExceptionRecord[];
  readonly checked: readonly CheckedFile[];
}): ProjectionEffect => {
  const checkedByFile = Map.groupBy(request.checked, (checked): string => checked.file);
  return request.records.every(
    (record) =>
      recordEffect({
        record,
        selected: request.selected,
        checked: request.checked,
        checkedByFile,
      }) === "in-effect",
  )
    ? "in-effect"
    : "not-in-effect";
};

const projectionEffect = (request: {
  readonly selected: readonly SelectedClause[];
  readonly records: readonly ExceptionRecord[];
  readonly queried: QueriedFiles;
}): ProjectionEffect => {
  const enabled = enabledEverywhere({
    ruleIds: request.selected.map((entry) => entry.ruleId),
    checked: request.queried.checked,
  });
  const exempting = exemptingEffect({
    selected: request.selected,
    records: request.records,
    checked: request.queried.checked,
  });
  return enabled === "in-effect" && exempting === "in-effect" ? "in-effect" : "not-in-effect";
};

const targetsOf = (request: {
  readonly selected: readonly SelectedClause[];
}): readonly RuleTarget[] =>
  request.selected.map((entry) => ({
    ruleId: entry.ruleId,
    clause: entry.clause.address,
    check: undefined,
  }));

const queryExceptions = (request: {
  readonly selected: readonly SelectedClause[];
  readonly records: readonly ExceptionRecord[];
  readonly queried: QueriedFiles;
}): readonly NativeException[] => [
  ...request.queried.ignored.flatMap((file) =>
    ignoreExceptionsOf({ targets: targetsOf(request), file }),
  ),
  ...request.queried.checked.flatMap((checked) =>
    overrideExceptionsOf({
      targets: targetsOf(request),
      checked,
      holding: (target) =>
        projectionHolding({
          records: request.records,
          clause: target.clause,
          file: checked.file,
        }) === "not-held"
          ? "does-not-hold"
          : "holds",
    }),
  ),
];

type LintFindings = {
  readonly hits: readonly Hit[];
  readonly nativeExceptions: readonly NativeException[];
  readonly measured: readonly MeasuredPair[];
};

const lintedFindings = (request: {
  readonly linted: LintedFile;
  readonly selected: readonly SelectedClause[];
  readonly path: PathPort;
  readonly sourceLines: LinesReader;
  readonly repoRoot: AbsolutePath;
}): Outcome<LintFindings> => {
  const file = parseableFile({
    linted: request.linted,
    path: request.path,
    repoRoot: request.repoRoot,
  });
  if (file.outcome === "failed") {
    return file;
  }
  const reading = mapMessagesToReading({
    file: file.value,
    messages: request.linted.messages,
    selected: request.selected,
  });
  if (reading.outcome === "failed") {
    return reading;
  }
  const lines = sourceLinesFor({
    file: file.value,
    ruleHits: reading.value.ruleHits,
    readLines: request.sourceLines,
  });
  return mappedOutcome({
    outcome: lines,
    map: (sourceLines): LintFindings => ({
      hits: hitsCutFrom({ file: file.value, ruleHits: reading.value.ruleHits, lines: sourceLines }),
      nativeExceptions: reading.value.nativeExceptions,
      measured: measuredOn({
        file: file.value,
        linted: request.linted,
        clauses: request.selected.map((entry) => entry.clause.address),
      }),
    }),
  });
};

const trackedExceptions = trackedExceptionsOfRules;

const reportWith = (request: {
  readonly projection: ReturnedEmbeddedRunReport["projection"];
  readonly slices: readonly SliceProblem[];
}): Outcome<EslintRunReport> => ({
  outcome: "ok",
  value: {
    hits: [],
    nativeExceptions: [],
    projection: request.projection,
    slices: request.slices,
    measured: [],
  },
});

const ruleIdsOf = (request: { readonly selected: readonly SelectedClause[] }): readonly string[] =>
  request.selected.map((entry) => entry.ruleId);

const governedRulesOf = (request: {
  readonly selected: readonly SelectedClause[];
}): readonly GovernedRule[] =>
  request.selected.map((entry) => ({
    ruleId: entry.ruleId,
    options: readLegacyEslintCheckOptions({
      address: entry.clause.address,
      settings: entry.settings,
      edition: entry.clause.edition,
    }),
  }));

const pluginsByNamespace = (request: {
  readonly selected: readonly SelectedClause[];
}): Readonly<Record<string, LoadedEslintPlugin>> =>
  Object.fromEntries(
    mapRulesToNamespaceSources({
      rules: mapSelectedToNamespacedRules({ selected: request.selected }),
      mapSourceToKey: ({ source }) => mapPieceSourceToKey(source),
    }).map(({ namespace, sources, rules }) => [
      namespace,
      mergeNamespacePlugins({ plugins: sources.map(({ plugin }) => plugin), rules }),
    ]),
  );

const selectedRulesOf = (request: {
  readonly selected: readonly SelectedClause[];
}): readonly SelectedRule[] =>
  request.selected.map((entry) => ({ ruleId: entry.ruleId, clause: entry.clause.address }));

const recordsUnderCheck = (request: {
  readonly records: readonly ExceptionRecord[];
  readonly checked: readonly CheckedFile[];
}): readonly ExceptionRecord[] => {
  const checkedFiles = new Set<string>(request.checked.map((checked) => checked.file));
  return request.records.filter(
    (record) => record.kind === "clause-wide-carve-out" || checkedFiles.has(record.file),
  );
};

const fileRecordsOf = (request: {
  readonly records: readonly ExceptionRecord[];
}): readonly Exclude<ExceptionRecord, { readonly kind: "clause-wide-carve-out" }>[] =>
  request.records.flatMap((record) => (record.kind === "clause-wide-carve-out" ? [] : [record]));

const governedLint = (request: {
  readonly run: EmbeddedRunRequest;
  readonly selected: readonly SelectedClause[];
  readonly eslint: EslintPort;
}): Promise<Outcome<readonly LintedFile[]>> => {
  if (request.run.files.length === 0 || request.selected.length === 0) {
    return Promise.resolve({ outcome: "ok", value: [] });
  }
  return request.eslint
    .createGovernanceInstance({
      repoRoot: request.run.repoRoot,
      plugins: pluginsByNamespace({ selected: request.selected }),
      rules: governedRulesOf({ selected: request.selected }),
    })
    .lintFiles({ files: request.run.files });
};

const governedReport = (request: {
  readonly run: EmbeddedRunRequest;
  readonly selected: readonly SelectedClause[];
  readonly status: ProjectionStatus;
  readonly ports: EslintRunnerPorts;
  readonly repository: EslintRepository;
  readonly query: QueryInstance;
  readonly queried: QueriedFiles;
  readonly lintedFiles: readonly LintedFile[];
}): Promise<Outcome<EslintRunReport>> => {
  const findings = gatheredOutcomes({
    outcomes: request.lintedFiles.map((linted) =>
      listedOutcome({
        outcome: lintedFindings({
          linted,
          selected: request.selected,
          path: request.ports.path,
          sourceLines: request.repository.sourceLines,
          repoRoot: request.run.repoRoot,
        }),
      }),
    ),
  });
  if (findings.outcome === "failed") {
    return Promise.resolve(findings);
  }
  return trackedExceptions({
    packageScriptsAt: request.repository.packageScriptsAt,
    suppressionsAt: request.repository.suppressionsAt,
    trackedPaths: request.run.trackedPaths,
    selectedRules: selectedRulesOf({ selected: request.selected }),
    judge: scriptOptionJudge({
      query: request.query,
      eslint: request.ports.eslint,
      path: request.ports.path,
      repoRoot: request.run.repoRoot,
      checked: request.queried.checked.map((checked) => checked.file),
    }),
  }).then((tracked) => {
    if (tracked.outcome === "failed") {
      return tracked;
    }
    return {
      outcome: "ok",
      value: {
        hits: findings.value.flatMap((found) => found.hits),
        nativeExceptions: [
          ...queryExceptions({
            selected: request.selected,
            records: request.run.records,
            queried: request.queried,
          }),
          ...findings.value.flatMap((found) => found.nativeExceptions),
          ...tracked.value,
        ],
        projection: request.status.projection,
        slices: request.status.slices,
        measured: findings.value.flatMap((found) => found.measured),
      },
    };
  });
};

const lintedReport = (request: {
  readonly run: EmbeddedRunRequest;
  readonly selected: readonly SelectedClause[];
  readonly status: ProjectionStatus;
  readonly ports: EslintRunnerPorts;
  readonly repository: EslintRepository;
  readonly query: QueryInstance;
  readonly queried: QueriedFiles;
}): Promise<Outcome<EslintRunReport>> =>
  governedLint({ run: request.run, selected: request.selected, eslint: request.ports.eslint }).then(
    (lintedFiles) =>
      lintedFiles.outcome === "failed"
        ? lintedFiles
        : governedReport({ ...request, lintedFiles: lintedFiles.value }),
  );

const createUnappliedSlice = (request: {
  readonly projectionFile: RepoPath;
  readonly folder: RepoPath;
  readonly state: "not-applied" | "nested-configuration";
  readonly selected: readonly SelectedClause[];
  readonly records: readonly ExceptionRecord[];
  readonly checked: readonly CheckedFile[];
}): readonly SliceProblem[] =>
  projectionEffect({
    selected: request.selected,
    records: recordsUnderCheck({ records: request.records, checked: request.checked }),
    queried: { ignored: [], checked: request.checked },
  }) === "not-in-effect"
    ? [
        {
          slice: mapRootToSlicePath({
            root: { placement: "package", directory: request.folder },
            projectionFile: request.projectionFile,
          }),
          state: request.state,
        },
      ]
    : [];

const listUnappliedSlices = (request: {
  readonly projectionFile: RepoPath;
  readonly roots: readonly ConfigRoot[];
  readonly selected: readonly SelectedClause[];
  readonly records: readonly ExceptionRecord[];
  readonly queried: QueriedFiles;
}): readonly SliceProblem[] => {
  const packages = packageFoldersOf({ roots: request.roots });
  const checkedByPackage = Map.groupBy(request.queried.checked, (entry) =>
    governingPackageOf({ file: entry.file, packages }),
  );
  const fileRecordsByPackage = Map.groupBy(fileRecordsOf({ records: request.records }), (record) =>
    governingPackageOf({ file: record.file, packages }),
  );
  const clauseWide = request.records.filter((record) => record.kind === "clause-wide-carve-out");
  return request.roots.flatMap((root) =>
    root.placement === "repository"
      ? []
      : createUnappliedSlice({
          projectionFile: request.projectionFile,
          folder: root.directory,
          state: "not-applied",
          selected: request.selected,
          records: [...clauseWide, ...(fileRecordsByPackage.get(root.directory) ?? [])],
          checked: checkedByPackage.get(root.directory) ?? [],
        }),
  );
};

const listNestedConfigurationSlices = (request: {
  readonly projectionFile: RepoPath;
  readonly folders: readonly RepoPath[];
  readonly selected: readonly SelectedClause[];
  readonly records: readonly ExceptionRecord[];
  readonly queried: QueriedFiles;
}): readonly SliceProblem[] => {
  const clauseWide = request.records.filter((record) => record.kind === "clause-wide-carve-out");
  return request.folders.flatMap((folder) => {
    const prefix = `${folder}/`;
    return createUnappliedSlice({
      projectionFile: request.projectionFile,
      folder,
      state: "nested-configuration",
      selected: request.selected,
      records: [
        ...clauseWide,
        ...fileRecordsOf({ records: request.records }).filter((record) =>
          record.file.startsWith(prefix),
        ),
      ],
      checked: request.queried.checked.filter((entry) => entry.file.startsWith(prefix)),
    });
  });
};

const createQueriedReport = (request: {
  readonly run: EmbeddedRunRequest;
  readonly selected: readonly SelectedClause[];
  readonly status: ProjectionStatus;
  readonly attributedRoots: readonly ConfigRoot[];
  readonly nestedFolders: readonly RepoPath[];
  readonly ports: EslintRunnerPorts;
  readonly repository: EslintRepository;
  readonly query: QueryInstance;
  readonly queried: Outcome<QueriedFiles>;
}): Promise<Outcome<EslintRunReport>> => {
  if (request.queried.outcome === "failed") {
    return Promise.resolve(request.queried);
  }
  const queried = request.queried.value;
  const records = recordsUnderCheck({ records: request.run.records, checked: queried.checked });
  if (projectionEffect({ selected: request.selected, records, queried }) === "not-in-effect") {
    const unapplied = listUnappliedSlices({
      projectionFile: request.ports.projectionFile,
      roots: request.attributedRoots,
      selected: request.selected,
      records: request.run.records,
      queried,
    });
    const nested = listNestedConfigurationSlices({
      projectionFile: request.ports.projectionFile,
      folders: request.nestedFolders,
      selected: request.selected,
      records: request.run.records,
      queried,
    });
    return Promise.resolve(
      reportWith({
        projection: "not-included",
        slices: [...request.status.slices, ...unapplied, ...nested],
      }),
    );
  }
  return lintedReport({ ...request, queried });
};

const governedRun = (request: {
  readonly run: EmbeddedRunRequest;
  readonly selected: readonly SelectedClause[];
  readonly status: ProjectionStatus;
  readonly roots: readonly ConfigRoot[];
  readonly lookup: ConfigLookup;
  readonly ports: EslintRunnerPorts;
  readonly repository: EslintRepository;
}): Promise<Outcome<EslintRunReport>> => {
  const lookup = request.lookup;
  const query = request.ports.eslint.createQueryInstance(
    lookup.kind === "repository-root"
      ? { repoRoot: request.run.repoRoot, configFile: lookup.configFile }
      : { repoRoot: request.run.repoRoot },
  );
  return queriedFiles({
    query,
    files: request.run.files,
    ruleIds: ruleIdsOf({ selected: request.selected }),
    location: {
      path: request.ports.path,
      repoRoot: request.run.repoRoot,
      governingIgnoreOf: cachedGoverningIgnores({ eslint: request.ports.eslint }),
      names: VERSION_ONE_NAMES,
    },
  }).then((queried) =>
    createQueriedReport({
      ...request,
      attributedRoots: lookup.kind === "repository-root" ? [] : request.roots,
      nestedFolders:
        lookup.kind === "repository-root"
          ? []
          : nestedConfigurationFoldersOf({
              settingsFile: VERSION_ONE_SETTINGS_FILE_NAME,
              trackedPaths: request.run.trackedPaths,
              files: request.run.files,
            }),
      query,
      queried,
    }),
  );
};

const createProjectionStatus = (request: {
  readonly current: CurrentProjection;
  readonly source: SliceSource;
  readonly roots: readonly ConfigRoot[];
  readonly projectionFiles: ProjectionFiles;
}): Outcome<ProjectionStatus> => {
  const generated = sliceTextOf({ ...request.source, root: { placement: "repository" } });
  if (generated.outcome === "failed") {
    return generated;
  }
  const slices = listPackageSliceProblems({
    ...request.source,
    projectionFiles: request.projectionFiles,
    roots: request.roots,
  });
  if (slices.outcome === "failed") {
    return slices;
  }
  const state = projectionState({ current: request.current, generated: generated.value });
  return {
    outcome: "ok",
    value: { projection: state === "current" ? "current" : "out-of-date", slices: slices.value },
  };
};

const addUnprojectedFolders = (request: {
  readonly report: Outcome<EslintRunReport>;
  readonly unprojectedFolders: EslintRunReport["unprojectedFolders"];
}): Outcome<EslintRunReport> =>
  request.report.outcome === "failed"
    ? request.report
    : {
        outcome: "ok",
        value:
          request.unprojectedFolders === undefined
            ? request.report.value
            : { ...request.report.value, unprojectedFolders: request.unprojectedFolders },
      };

const runSelectedClauses = (request: {
  readonly run: EmbeddedRunRequest;
  readonly selected: readonly SelectedClause[];
  readonly origin: ImportOrigin;
  readonly ports: EslintRunnerPorts;
}): Promise<Outcome<EslintRunReport>> => {
  const { projectionFile } = request.ports;
  const repository = request.ports.repositoryAt({ repoRoot: request.run.repoRoot });
  const states = repository.projectionFiles.currentOf({ files: [projectionFile] });
  if (states.outcome === "failed") {
    return Promise.resolve(states);
  }
  const current = projectionStateAt({ states: states.value, file: projectionFile });
  if (current.outcome === "failed") {
    return Promise.resolve(current);
  }
  if (current.value.presence === "absent") {
    return Promise.resolve(reportWith({ projection: "missing", slices: [] }));
  }
  const lookup = repository.teamConfigLookup({ trackedPaths: request.run.trackedPaths });
  if (lookup.outcome === "failed") {
    return Promise.resolve(lookup);
  }
  const roots = configRootsOf({
    trackedPaths: request.run.trackedPaths,
    declared: request.run.declaredConfigRoots,
    lookup: lookup.value.kind,
  });
  const status = createProjectionStatus({
    current: current.value,
    source: {
      projectionFile,
      clauses: projectionClausesOf({ configured: request.selected }),
      records: request.run.records,
      origin: sliceOriginOf({ path: request.ports.path, origin: request.origin }),
    },
    roots,
    projectionFiles: repository.projectionFiles,
  });
  if (status.outcome === "failed") {
    return Promise.resolve(status);
  }
  const unprojectedFolders = unprojectedFoldersOf({
    settingsFile: VERSION_ONE_SETTINGS_FILE_NAME,
    trackedPaths: request.run.trackedPaths,
    files: request.run.files,
    lookup: lookup.value.kind,
  });
  return governedRun({
    ...request,
    repository,
    status: {
      ...status.value,
      slices: [
        ...status.value.slices,
        ...listUnconfiguredSlices({
          projectionFile,
          folderConfiguration: repository.folderConfiguration,
          run: request.run,
          roots,
        }),
      ],
    },
    roots,
    lookup: lookup.value,
  }).then((report) => addUnprojectedFolders({ report, unprojectedFolders }));
};

const importOriginOf = (request: {
  readonly ports: Pick<EslintRunnerPorts, "coreInstall">;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}): Outcome<ImportOrigin> => {
  const install = request.ports.coreInstall({ installRoot: request.installRoot });
  return install.outcome === "failed"
    ? install
    : {
        outcome: "ok",
        value: {
          repoRoot: request.repoRoot,
          installRoot: request.installRoot,
          install: install.value,
        },
      };
};

type ProjectionPorts = Pick<
  EslintRunnerPorts,
  "coreInstall" | "path" | "repositoryAt" | "projectionFile"
>;

const createEslintProjectionPlan = (request: {
  readonly request: ProjectionRequest;
  readonly ports: ProjectionPorts;
}): Outcome<Parameters<typeof slicedProjectionWrites>[0]> => {
  const origin = importOriginOf({
    ports: request.ports,
    repoRoot: request.request.repoRoot,
    installRoot: request.request.installRoot,
  });
  if (origin.outcome === "failed") {
    return origin;
  }
  const configured = configuredSelection({
    clauses: request.request.clauses,
    path: request.ports.path,
    origin: origin.value,
  });
  if (configured.outcome === "failed") {
    return configured;
  }
  const repository = request.ports.repositoryAt({ repoRoot: request.request.repoRoot });
  const source = {
    projectionFile: request.ports.projectionFile,
    projectionFiles: repository.projectionFiles,
    clauses: projectionClausesOf({ configured: configured.value }),
    records: request.request.records,
    origin: sliceOriginOf({ path: request.ports.path, origin: origin.value }),
  };
  return {
    outcome: "ok",
    value: {
      ...source,
      roots: configRootsOf({
        trackedPaths: request.request.trackedPaths,
        declared: request.request.declaredConfigRoots,
        lookup: repository.configLookup({ trackedPaths: request.request.trackedPaths }),
      }),
      trackedPaths: request.request.trackedPaths,
    },
  };
};

const projectedWrite = (request: {
  readonly request: ProjectionRequest;
  readonly ports: ProjectionPorts;
}): Promise<Outcome<readonly ProjectionWrite[]>> => {
  const plan = createEslintProjectionPlan(request);
  return Promise.resolve(plan.outcome === "failed" ? plan : slicedProjectionWrites(plan.value));
};

const mapVersionOneProjectionImports = (request: {
  readonly projectionFile: VersionOneProjectionFile;
  readonly ports: ProjectionPorts;
}): Outcome<string> => {
  const { projection, file, text } = request.projectionFile;
  const imports = findVersionOneImports({ text });
  if (imports.length === 0) {
    return { outcome: "ok", value: text };
  }
  const plan = createEslintProjectionPlan({ request: projection, ports: request.ports });
  if (plan.outcome === "failed") {
    return plan;
  }
  const importingDirectory = request.ports.path.directoryOf({
    path: createAbsolutePath({ root: projection.repoRoot, file }),
  });
  if (!isAbsolutePath(importingDirectory)) {
    return {
      outcome: "failed",
      error: { kind: "tool-failed", detail: `the folder of ${file} is not an absolute path` },
    };
  }
  const namespaces = createNamespaceImports({
    clauses: plan.value.clauses,
    importingDirectory,
    origin: plan.value.origin,
  });
  if (namespaces.outcome === "failed") {
    return namespaces;
  }
  const namespacePluginSpecifier = createNamespacePluginSpecifier({
    importingDirectory,
    origin: plan.value.origin,
  });
  return namespacePluginSpecifier.outcome === "failed"
    ? namespacePluginSpecifier
    : mapVersionOneImportsToVersionTwo({
        text,
        imports,
        namespaces: namespaces.value,
        namespacePluginSpecifier: namespacePluginSpecifier.value,
      });
};

const ranClauses = (request: {
  readonly run: EmbeddedRunRequest;
  readonly ports: EslintRunnerPorts;
}): ReturnType<EmbeddedRunner["run"]> => {
  const origin = importOriginOf({
    ports: request.ports,
    repoRoot: request.run.repoRoot,
    installRoot: request.run.installRoot,
  });
  if (origin.outcome === "failed") {
    return Promise.resolve(origin);
  }
  return request.ports.eslint.reusedRuleSources
    .read({
      sources: mapPieceSettingsToReusedSources({
        settings: request.run.clauses.map(({ settings }) => settings),
      }),
    })
    .then((reusedRules) =>
      reusedRules.outcome === "failed"
        ? reusedRules
        : selectedClauses({
            clauses: request.run.clauses,
            path: request.ports.path,
            origin: origin.value,
            sources: { modules: request.ports.modules, reusedRules: reusedRules.value },
          }).then((selected) =>
            selected.outcome === "failed"
              ? selected
              : runSelectedClauses({
                  run: request.run,
                  selected: selected.value,
                  origin: origin.value,
                  ports: request.ports,
                }),
          ),
    );
};

export const ESLINT_PROJECTED_KINDS: readonly NativeException["kind"][] = [
  "config-override",
  "inline-disable",
];

export const eslintRunnerOver = (ports: EslintRunnerPorts): EmbeddedRunner => ({
  exceptionPath: "embedded",
  projectedKinds: ESLINT_PROJECTED_KINDS,
  run: (request) => ranClauses({ run: request, ports }),
  conform: (request) =>
    conformedCases({
      clause: request.clause,
      cases: request.cases,
      path: ports.path,
      eslint: ports.eslint,
      loadedPlugin: ({ configured }) =>
        ports.eslint.reusedRuleSources
          .read({ sources: mapPieceSettingsToReusedSources({ settings: [configured.settings] }) })
          .then((reusedRules) =>
            reusedRules.outcome === "failed"
              ? reusedRules
              : loadedPlugin({
                  configured,
                  modules: ports.modules,
                  reusedRules: reusedRules.value,
                }),
          ),
    }),
  project: (request) => projectedWrite({ request, ports }),
});

export const createEslintRunner = (
  platform: EslintPlatformPorts & { readonly projectionFile: RepoPath },
): EmbeddedRunner =>
  eslintRunnerOver({
    projectionFile: platform.projectionFile,
    repositoryAt: ({ repoRoot }) => eslintRepositoryOver({ ...platform, repoRoot }),
    coreInstall: ({ installRoot }) => coreInstallOf({ ...platform, installRoot }),
    modules: platform.modules,
    path: platform.path,
    eslint: platform.eslint,
  });

export const createVersionOneProjectionPort = (platform: {
  readonly projectionFile: RepoPath;
  readonly fileText: FileTextPort;
  readonly fileRemoval: FileRemovalPort;
  readonly path: PathPort;
  readonly moduleExtension: EslintPlatformPorts["moduleExtension"];
}): VersionOneProjectionPort => {
  const ports: ProjectionPorts = {
    projectionFile: platform.projectionFile,
    path: platform.path,
    repositoryAt: ({ repoRoot }) => eslintRepositoryOver({ ...platform, repoRoot }),
    coreInstall: ({ installRoot }) => coreInstallOf({ ...platform, installRoot }),
  };
  return {
    inspect: async (request) => {
      const plan = createEslintProjectionPlan({ request, ports });
      if (plan.outcome === "failed") return plan;
      return {
        outcome: "ok",
        value: {
          files: plan.value.roots.map((root) =>
            mapRootToSlicePath({ root, projectionFile: platform.projectionFile }),
          ),
          ruleIds: new Map(
            plan.value.clauses.map(({ address, ruleId }) => [
              clauseAddressText({ address }),
              ruleId,
            ]),
          ),
        },
      };
    },
    prepare: (request) => projectedWrite({ request, ports }),
    mapImportsToVersionTwo: (projectionFile) =>
      Promise.resolve(mapVersionOneProjectionImports({ projectionFile, ports })),
  };
};

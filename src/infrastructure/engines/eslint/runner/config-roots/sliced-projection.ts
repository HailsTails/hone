import type { OffBlock } from "../../../../../application/ports/engine/projection-steps.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { createAbsolutePath } from "../../../../../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { ProjectionWrite } from "../../../../../domain/runner/runner-result-types.ts";
import type { SettingsFileName } from "../../../../../domain/settings/settings-file.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { RuleOptions } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { mapRulesToNamespaceSources, type NamespaceSources } from "../pieces/namespace-sources.ts";
import type { CoreInstall } from "../projection/core-install.ts";
import { type ProjectionStates, readProjectionState } from "../projection/projection-states.ts";
import { type ProjectedPiece, createProjectionText } from "../projection/projection-text.ts";
import {
  createNamespacePluginImport,
  createReusedRulesImport,
  type ProjectionFiles,
  pluginImportOf,
  projectionState,
} from "../projection/projection.ts";
import {
  type ConfigRoot,
  createOrphanedSliceDirectories,
  createSliceOffBlocks,
  mapRootToSlicePath,
} from "./projection-slices.ts";

export type ProjectionRule = {
  readonly ruleId: string;
  readonly options: RuleOptions;
  readonly pluginNamespace: string;
  readonly rule: string;
  readonly source: ProjectionSource;
};

export type ProjectionSource =
  | { readonly kind: "module"; readonly pieceRoot: string; readonly pluginModule: string }
  | { readonly kind: "reused"; readonly reuses: ReusedRuleSource };

export type SliceOrigin = {
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly install: CoreInstall;
};

type Outcome<Value> = Result<Value, RunnerFailure>;

type SliceSource = {
  readonly projectionFile: RepoPath;
  readonly rules: readonly ProjectionRule[];
  readonly offBlocks: readonly OffBlock[];
  readonly origin: SliceOrigin;
};

const importingDirectoryOf = (request: {
  readonly origin: SliceOrigin;
  readonly root: ConfigRoot;
}): AbsolutePath =>
  request.root.placement === "repository"
    ? request.origin.repoRoot
    : createAbsolutePath({ root: request.origin.repoRoot, file: request.root.directory });

const createNamespaceImport = (request: {
  readonly source: ProjectionSource;
  readonly importingDirectory: AbsolutePath;
  readonly origin: SliceOrigin;
}): Outcome<readonly string[]> => {
  const { source } = request;
  if (source.kind === "reused") {
    const reusedImport = createReusedRulesImport({
      path: request.origin.path,
      importingDirectory: request.importingDirectory,
      installRoot: request.origin.installRoot,
      install: request.origin.install,
      reuses: source.reuses,
    });
    return reusedImport.placement === "importable"
      ? { outcome: "ok", value: [reusedImport.specifier] }
      : {
          outcome: "failed",
          error: {
            kind: "tool-failed",
            detail: {
              kind: "unconverted",
              text: `the ${source.reuses} reused rules cannot be imported from ${request.importingDirectory}`,
            },
          },
        };
  }
  const pluginImport = pluginImportOf({
    path: request.origin.path,
    importingDirectory: request.importingDirectory,
    install: request.origin.install,
    pieceRoot: source.pieceRoot,
    pluginModule: source.pluginModule,
  });
  return pluginImport.placement === "piece-on-another-root"
    ? {
        outcome: "failed",
        error: {
          kind: "piece-invalid",
          pieceRoot: source.pieceRoot,
          detail: { kind: "on-another-root" },
        },
      }
    : { outcome: "ok", value: [pluginImport.specifier] };
};

export const createNamespacePluginSpecifier = (request: {
  readonly importingDirectory: AbsolutePath;
  readonly origin: SliceOrigin;
}): Outcome<string> => {
  const namespacePluginImport = createNamespacePluginImport({
    path: request.origin.path,
    importingDirectory: request.importingDirectory,
    installRoot: request.origin.installRoot,
    install: request.origin.install,
  });
  return namespacePluginImport.placement === "importable"
    ? { outcome: "ok", value: namespacePluginImport.specifier }
    : {
        outcome: "failed",
        error: {
          kind: "tool-failed",
          detail: {
            kind: "unconverted",
            text: `the namespace plugin cannot be imported from ${request.importingDirectory}`,
          },
        },
      };
};

const mapProjectionSourceToKey = (request: {
  readonly source: ProjectionSource;
  readonly path: PathPort;
}): string => {
  const { source } = request;
  return source.kind === "reused"
    ? source.reuses
    : request.path.join({ segments: [source.pieceRoot, source.pluginModule] });
};

export type NamespaceRuleSource = Pick<ProjectionRule, "pluginNamespace" | "rule" | "source">;

const mapRulesToNamespaces = (request: {
  readonly rules: readonly NamespaceRuleSource[];
  readonly path: PathPort;
}): readonly NamespaceSources<ProjectionSource>[] =>
  mapRulesToNamespaceSources({
    rules: request.rules.map((entry) => ({
      namespace: entry.pluginNamespace,
      rule: entry.rule,
      source: entry.source,
    })),
    mapSourceToKey: (source) => mapProjectionSourceToKey({ source, path: request.path }),
  });

const createNamespaceImportSources = (request: {
  readonly namespace: NamespaceSources<ProjectionSource>;
  readonly importingDirectory: AbsolutePath;
  readonly origin: SliceOrigin;
}): Outcome<readonly NamespaceSources<string>[]> => {
  const specifiers = gatheredOutcomes({
    outcomes: request.namespace.sources.map((source) =>
      createNamespaceImport({ ...request, source }),
    ),
  });
  return specifiers.outcome === "failed"
    ? specifiers
    : {
        outcome: "ok",
        value: [
          {
            namespace: request.namespace.namespace,
            sources: specifiers.value,
            rules: request.namespace.rules,
          },
        ],
      };
};

export const createNamespaceImports = (request: {
  readonly rules: readonly NamespaceRuleSource[];
  readonly importingDirectory: AbsolutePath;
  readonly origin: SliceOrigin;
}): Outcome<readonly NamespaceSources<string>[]> =>
  gatheredOutcomes({
    outcomes: mapRulesToNamespaces({ rules: request.rules, path: request.origin.path }).map(
      (namespace) => createNamespaceImportSources({ ...request, namespace }),
    ),
  });

const mapNamespaceToProjectedPiece = (request: {
  readonly namespace: NamespaceSources<string>;
  readonly rules: readonly ProjectionRule[];
}): ProjectedPiece => ({
  pluginNamespace: request.namespace.namespace,
  pluginImports: request.namespace.sources,
  pluginRules: request.namespace.rules,
  rules: request.rules
    .filter((entry) => entry.pluginNamespace === request.namespace.namespace)
    .map((entry) => ({ ruleId: entry.ruleId, options: entry.options })),
});

export const sliceTextOf = (
  request: SliceSource & { readonly root: ConfigRoot },
): Outcome<string> => {
  const importingDirectory = importingDirectoryOf(request);
  const namespaces = createNamespaceImports({
    rules: request.rules,
    importingDirectory,
    origin: request.origin,
  });
  if (namespaces.outcome === "failed") {
    return namespaces;
  }
  const namespacePluginSpecifier = createNamespacePluginSpecifier({
    importingDirectory,
    origin: request.origin,
  });
  if (namespacePluginSpecifier.outcome === "failed") {
    return namespacePluginSpecifier;
  }
  return {
    outcome: "ok",
    value: createProjectionText({
      selectedPieces: namespaces.value.map((namespace) =>
        mapNamespaceToProjectedPiece({ namespace, rules: request.rules }),
      ),
      offBlocks: createSliceOffBlocks(request),
      namespacePluginSpecifier: namespacePluginSpecifier.value,
    }),
  };
};

type RootPlan = { readonly file: RepoPath; readonly text: string };

type OrphanPlan = { readonly file: RepoPath; readonly decision: "remove" | "leave" };

type SlicePlan = { readonly roots: readonly RootPlan[]; readonly orphans: readonly OrphanPlan[] };

export type SlicedProjection = SliceSource & {
  readonly settingsFile: SettingsFileName;
  readonly projectionFiles: ProjectionFiles;
  readonly roots: readonly ConfigRoot[];
  readonly trackedPaths: readonly RepoPath[];
};

const createRootPlan = (
  request: SliceSource & { readonly root: ConfigRoot },
): Outcome<RootPlan> => {
  const generated = sliceTextOf(request);
  return generated.outcome === "failed"
    ? generated
    : { outcome: "ok", value: { file: mapRootToSlicePath(request), text: generated.value } };
};

const createOrphanPlan = (
  request: SliceSource & { readonly states: ProjectionStates; readonly directory: RepoPath },
): Outcome<OrphanPlan> => {
  const root: ConfigRoot = { placement: "package", directory: request.directory };
  const file = mapRootToSlicePath({ ...request, root });
  const regenerated = sliceTextOf({ ...request, root });
  if (regenerated.outcome === "failed") {
    return regenerated;
  }
  const current = readProjectionState({ states: request.states, file });
  if (current.outcome === "failed") {
    return current;
  }
  return {
    outcome: "ok",
    value: {
      file,
      decision:
        projectionState({ current: current.value, generated: regenerated.value }) === "current"
          ? "remove"
          : "leave",
    },
  };
};

const createSlicePlan = (request: SlicedProjection): Outcome<SlicePlan> => {
  const orphanDirectories = createOrphanedSliceDirectories(request);
  const states = request.projectionFiles.currentOf({
    files: [
      ...request.roots.map((root) => mapRootToSlicePath({ ...request, root })),
      ...orphanDirectories.map((directory) =>
        mapRootToSlicePath({ ...request, root: { placement: "package", directory } }),
      ),
    ],
  });
  if (states.outcome === "failed") {
    return states;
  }
  const roots = gatheredOutcomes({
    outcomes: request.roots.map((root) =>
      listedOutcome({ outcome: createRootPlan({ ...request, root }) }),
    ),
  });
  if (roots.outcome === "failed") {
    return roots;
  }
  const orphans = gatheredOutcomes({
    outcomes: orphanDirectories.map((directory) =>
      listedOutcome({ outcome: createOrphanPlan({ ...request, states: states.value, directory }) }),
    ),
  });
  return orphans.outcome === "failed"
    ? orphans
    : { outcome: "ok", value: { roots: roots.value, orphans: orphans.value } };
};

const appliedOrphan = (request: {
  readonly projectionFiles: ProjectionFiles;
  readonly orphan: OrphanPlan;
}): Outcome<ProjectionWrite> => {
  if (request.orphan.decision === "leave") {
    return { outcome: "ok", value: { path: request.orphan.file, effect: "left-in-place" } };
  }
  const removed = request.projectionFiles.removeAt({ file: request.orphan.file });
  return removed.outcome === "failed"
    ? removed
    : { outcome: "ok", value: { path: request.orphan.file, effect: "removed" } };
};

const appliedPlan = (request: {
  readonly projectionFiles: ProjectionFiles;
  readonly plan: SlicePlan;
}): Outcome<readonly ProjectionWrite[]> =>
  gatheredOutcomes({
    outcomes: [
      ...request.plan.roots.map((root) =>
        listedOutcome({
          outcome: request.projectionFiles.writeAt({ file: root.file, text: root.text }),
        }),
      ),
      ...request.plan.orphans.map((orphan) =>
        listedOutcome({ outcome: appliedOrphan({ ...request, orphan }) }),
      ),
    ],
  });

export const slicedProjectionWrites = (
  request: SlicedProjection,
): Outcome<readonly ProjectionWrite[]> => {
  const plan = createSlicePlan(request);
  return plan.outcome === "failed" ? plan : appliedPlan({ ...request, plan: plan.value });
};

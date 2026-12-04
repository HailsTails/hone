import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import {
  createAbsolutePath,
  NOT_AN_ABSOLUTE_PATH,
} from "../../../../../domain/repository/absolute-within.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import type { SliceProblem } from "../../../../../domain/runner/mechanism-run.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { ProjectionWrite } from "../../../../../domain/runner/runner-result-types.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { RuleOptions } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { mapRulesToNamespaceSources, type NamespaceSources } from "../pieces/namespace-sources.ts";
import type { CoreInstall } from "../projection/core-install.ts";
import { type ProjectionStates, projectionStateAt } from "../projection/projection-states.ts";
import { type ProjectedPiece, projectionText } from "../projection/projection-text.ts";
import {
  createNamespacePluginImport,
  createReusedRulesImport,
  type ProjectionFiles,
  pluginImportOf,
  projectionState,
} from "../projection/projection.ts";
import {
  type ConfigRoot,
  orphanedSliceDirectoriesOf,
  sliceRecordsOf,
  slicePathOf,
} from "./projection-slices.ts";

export type ProjectionClause = {
  readonly address: ClauseAddress;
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
  readonly clauses: readonly ProjectionClause[];
  readonly records: readonly ExceptionRecord[];
  readonly origin: SliceOrigin;
};

const createImportingDirectory = (request: {
  readonly origin: SliceOrigin;
  readonly root: ConfigRoot;
}): Outcome<AbsolutePath> => {
  if (request.root.placement === "repository") {
    return { outcome: "ok", value: request.origin.repoRoot };
  }
  const directory = createAbsolutePath({
    root: request.origin.repoRoot,
    file: request.root.directory,
  });
  return directory.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "tool-failed",
          detail: `${request.root.directory}: ${NOT_AN_ABSOLUTE_PATH}`,
        },
      }
    : directory;
};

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
            detail: `the ${source.reuses} reused rules cannot be imported from ${request.importingDirectory}`,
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
          detail:
            "the piece is on a different root from the repository, so the committed projection cannot import it by a relative path",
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
          detail: `the namespace plugin cannot be imported from ${request.importingDirectory}`,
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

export type NamespaceClause = Pick<ProjectionClause, "pluginNamespace" | "rule" | "source">;

const mapClausesToNamespaces = (request: {
  readonly clauses: readonly NamespaceClause[];
  readonly path: PathPort;
}): readonly NamespaceSources<ProjectionSource>[] =>
  mapRulesToNamespaceSources({
    rules: request.clauses.map((clause) => ({
      namespace: clause.pluginNamespace,
      rule: clause.rule,
      source: clause.source,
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
  readonly clauses: readonly NamespaceClause[];
  readonly importingDirectory: AbsolutePath;
  readonly origin: SliceOrigin;
}): Outcome<readonly NamespaceSources<string>[]> =>
  gatheredOutcomes({
    outcomes: mapClausesToNamespaces({ clauses: request.clauses, path: request.origin.path }).map(
      (namespace) => createNamespaceImportSources({ ...request, namespace }),
    ),
  });

const mapNamespaceToProjectedPiece = (request: {
  readonly namespace: NamespaceSources<string>;
  readonly clauses: readonly ProjectionClause[];
}): ProjectedPiece => ({
  pluginNamespace: request.namespace.namespace,
  pluginImports: request.namespace.sources,
  pluginRules: request.namespace.rules,
  clauses: request.clauses
    .filter((entry) => entry.pluginNamespace === request.namespace.namespace)
    .map((entry) => ({
      address: entry.address,
      ruleId: entry.ruleId,
      options: entry.options,
    })),
});

export const sliceTextOf = (
  request: SliceSource & { readonly root: ConfigRoot },
): Outcome<string> => {
  const directory = createImportingDirectory(request);
  if (directory.outcome === "failed") {
    return directory;
  }
  const importingDirectory = directory.value;
  const namespaces = createNamespaceImports({
    clauses: request.clauses,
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
    value: projectionText({
      selectedPieces: namespaces.value.map((namespace) =>
        mapNamespaceToProjectedPiece({ namespace, clauses: request.clauses }),
      ),
      records: sliceRecordsOf(request),
      namespacePluginSpecifier: namespacePluginSpecifier.value,
    }),
  };
};

const packageSliceProblem = (
  request: SliceSource & { readonly states: ProjectionStates; readonly root: ConfigRoot },
): Outcome<readonly SliceProblem[]> => {
  const slice = slicePathOf(request);
  const generated = sliceTextOf(request);
  if (generated.outcome === "failed") {
    return generated;
  }
  const current = projectionStateAt({ states: request.states, file: slice });
  if (current.outcome === "failed") {
    return current;
  }
  const state = projectionState({ current: current.value, generated: generated.value });
  return { outcome: "ok", value: state === "current" ? [] : [{ slice, state }] };
};

export const packageSliceProblemsOf = (
  request: SliceSource & {
    readonly projectionFiles: ProjectionFiles;
    readonly roots: readonly ConfigRoot[];
  },
): Outcome<readonly SliceProblem[]> => {
  const packageRoots = request.roots.filter((root) => root.placement === "package");
  if (packageRoots.length === 0) {
    return { outcome: "ok", value: [] };
  }
  const states = request.projectionFiles.currentOf({
    files: packageRoots.map((root) => slicePathOf({ root })),
  });
  if (states.outcome === "failed") {
    return states;
  }
  return gatheredOutcomes({
    outcomes: packageRoots.map((root) =>
      packageSliceProblem({ ...request, states: states.value, root }),
    ),
  });
};

type RootPlan = { readonly file: RepoPath; readonly text: string };

type OrphanPlan = { readonly file: RepoPath; readonly decision: "remove" | "leave" };

type SlicePlan = { readonly roots: readonly RootPlan[]; readonly orphans: readonly OrphanPlan[] };

type PlanRequest = SliceSource & {
  readonly projectionFiles: ProjectionFiles;
  readonly roots: readonly ConfigRoot[];
  readonly trackedPaths: readonly RepoPath[];
};

const rootPlan = (request: SliceSource & { readonly root: ConfigRoot }): Outcome<RootPlan> => {
  const generated = sliceTextOf(request);
  return generated.outcome === "failed"
    ? generated
    : { outcome: "ok", value: { file: slicePathOf(request), text: generated.value } };
};

const orphanPlan = (
  request: SliceSource & { readonly states: ProjectionStates; readonly directory: RepoPath },
): Outcome<OrphanPlan> => {
  const root: ConfigRoot = { placement: "package", directory: request.directory };
  const file = slicePathOf({ root });
  const regenerated = sliceTextOf({ ...request, root });
  if (regenerated.outcome === "failed") {
    return regenerated;
  }
  const current = projectionStateAt({ states: request.states, file });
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

const slicePlanOf = (request: PlanRequest): Outcome<SlicePlan> => {
  const orphanDirectories = orphanedSliceDirectoriesOf(request);
  const states = request.projectionFiles.currentOf({
    files: [
      ...request.roots.map((root) => slicePathOf({ root })),
      ...orphanDirectories.map((directory) =>
        slicePathOf({ root: { placement: "package", directory } }),
      ),
    ],
  });
  if (states.outcome === "failed") {
    return states;
  }
  const roots = gatheredOutcomes({
    outcomes: request.roots.map((root) =>
      listedOutcome({ outcome: rootPlan({ ...request, root }) }),
    ),
  });
  if (roots.outcome === "failed") {
    return roots;
  }
  const orphans = gatheredOutcomes({
    outcomes: orphanDirectories.map((directory) =>
      listedOutcome({ outcome: orphanPlan({ ...request, states: states.value, directory }) }),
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
  request: PlanRequest,
): Outcome<readonly ProjectionWrite[]> => {
  const plan = slicePlanOf(request);
  return plan.outcome === "failed" ? plan : appliedPlan({ ...request, plan: plan.value });
};

import type { ProjectionRequest } from "../../../../../application/ports/engine/runner-module.ts";
import type { FileRemovalPort } from "../../../../../application/ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type {
  VersionOneProjectionFile,
  VersionOneProjectionPort,
  VersionTwoImports,
} from "../../../../../application/ports/upgrade/version-one-projection-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../../../domain/repository/absolute-path.ts";
import { createAbsolutePath } from "../../../../../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { mapFailureToFailures } from "../../../../../domain/runner/runner-failure.ts";
import type { RunnerClause } from "../../../../../domain/runner/runner-module-types.ts";
import type {
  NativeException,
  ProjectionWrite,
} from "../../../../../domain/runner/runner-result-types.ts";
import type { EslintPlatformPorts } from "../checks-runner/checks-ports.ts";
import { createConfigRoots, mapRootToSlicePath } from "../config-roots/projection-slices.ts";
import {
  createNamespaceImports,
  createNamespacePluginSpecifier,
  type ProjectionClause,
  type SliceOrigin,
  slicedProjectionWrites,
} from "../config-roots/sliced-projection.ts";
import {
  type ConfiguredClause,
  configuredClause,
  type Outcome,
  pieceInvalid,
} from "../conformance/eslint-conform.ts";
import { readLegacyEslintCheckOptions } from "../pieces/check-options.ts";
import { findRepeatedRule, type NamespacedRule } from "../pieces/namespace-sources.ts";
import { type CoreInstall, coreInstallOf } from "../projection/core-install.ts";
import { pluginImportOf } from "../projection/projection.ts";
import {
  findVersionOneImports,
  mapVersionOneImportsToVersionTwo,
} from "../projection/version-one-imports.ts";
import { type EslintRepository, eslintRepositoryOver } from "./eslint-repository.ts";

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

const importOriginOf = (request: {
  readonly ports: Pick<ProjectionPorts, "coreInstall">;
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

type ProjectionPorts = {
  readonly projectionFile: RepoPath;
  readonly path: PathPort;
  readonly repositoryAt: (request: { readonly repoRoot: AbsolutePath }) => EslintRepository;
  readonly coreInstall: (request: { readonly installRoot: AbsolutePath }) => Outcome<CoreInstall>;
};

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
      roots: createConfigRoots({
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
}): Outcome<VersionTwoImports> => {
  const { projection, file, text } = request.projectionFile;
  const imports = findVersionOneImports({ text });
  if (imports.length === 0) {
    return { outcome: "ok", value: { text, droppedNamespaces: [] } };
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
    : {
        outcome: "ok",
        value: mapVersionOneImportsToVersionTwo({
          text,
          imports,
          namespaces: namespaces.value,
          namespacePluginSpecifier: namespacePluginSpecifier.value,
        }),
      };
};

export const ESLINT_PROJECTED_KINDS: readonly NativeException["kind"][] = [
  "config-override",
  "inline-disable",
];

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
      if (plan.outcome === "failed") return mapFailureToFailures(plan);
      return {
        outcome: "ok",
        value: {
          files: plan.value.roots.map((root) =>
            mapRootToSlicePath({ root, projectionFile: platform.projectionFile }),
          ),
          clauseRuleIds: plan.value.clauses.map(({ address, ruleId }) => ({
            clause: address,
            ruleId,
          })),
        },
      };
    },
    prepare: (request) => projectedWrite({ request, ports }).then(mapFailureToFailures),
    mapImportsToVersionTwo: (projectionFile) =>
      Promise.resolve(
        mapFailureToFailures(mapVersionOneProjectionImports({ projectionFile, ports })),
      ),
  };
};

import { z } from "zod";

import type {
  NamespacePluginRequest,
  NamespacePluginsRequest,
  NamespacePluginStatements,
  ProjectionRuleInput,
  ProjectionSteps,
  ProjectionStepsPlatform,
  ProjectionStepsRequest,
} from "../../../../../application/ports/engine/projection-steps.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../../../domain/repository/absolute-path.ts";
import { createAbsolutePath } from "../../../../../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import { mapFailureToFailures } from "../../../../../domain/runner/runner-failure.ts";
import { eslintPieceSettingsSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import type { EslintPieceSettings } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { type Outcome, pieceInvalid } from "../conformance/eslint-conform.ts";
import { readEslintCheckOptions } from "../pieces/check-options.ts";
import {
  findRepeatedRule,
  type NamespacedRule,
  type NamespaceSources,
} from "../pieces/namespace-sources.ts";
import { type CoreInstall, coreInstallOf } from "../projection/core-install.ts";
import { createNamespacePluginText } from "../projection/namespace-plugin-text.ts";
import { pluginImportOf } from "../projection/projection.ts";
import { reservedNamespace } from "../toolchain/eslint-instance.ts";
import { createEslintRepository } from "./eslint-repository.ts";
import { createConfigRoots, mapRootToSlicePath } from "./projection-slices.ts";
import {
  createNamespaceImports,
  createNamespacePluginSpecifier,
  type ProjectionRule,
  type SliceOrigin,
  type SlicedProjection,
  slicedProjectionWrites,
} from "./sliced-projection.ts";

type SelectedRule = {
  readonly input: ProjectionRuleInput;
  readonly settings: EslintPieceSettings;
};

const parseRule = (request: { readonly input: ProjectionRuleInput }): Outcome<SelectedRule> => {
  const { input } = request;
  const settings = eslintPieceSettingsSchema.safeParse(input.settings);
  if (!settings.success) {
    return pieceInvalid({ pieceRoot: input.pieceRoot, detail: z.prettifyError(settings.error) });
  }
  if (settings.data.pluginNamespace === reservedNamespace) {
    return pieceInvalid({
      pieceRoot: input.pieceRoot,
      detail: `the plugin namespace ${reservedNamespace} is reserved for ${TOOL_IDENTITY.command}'s own rules`,
    });
  }
  return { outcome: "ok", value: { input, settings: settings.data } };
};

const createImportableRule = (request: {
  readonly input: ProjectionRuleInput;
  readonly origin: SliceOrigin;
}): Outcome<SelectedRule> => {
  const parsed = parseRule(request);
  if (parsed.outcome === "failed" || parsed.value.settings.reuses !== undefined) {
    return parsed;
  }
  const pluginImport = pluginImportOf({
    path: request.origin.path,
    importingDirectory: request.origin.repoRoot,
    install: request.origin.install,
    pieceRoot: request.input.pieceRoot,
    pluginModule: parsed.value.settings.pluginModule,
  });
  return pluginImport.placement === "piece-on-another-root"
    ? pieceInvalid({
        pieceRoot: request.input.pieceRoot,
        detail:
          "the piece is on a different root from the repository, so the committed projection cannot import it by a relative path",
      })
    : parsed;
};

const mapSelectedToNamespacedRules = (request: {
  readonly selected: readonly SelectedRule[];
}): readonly NamespacedRule<SelectedRule>[] =>
  request.selected.map((entry) => ({
    namespace: entry.settings.pluginNamespace,
    rule: entry.settings.rule,
    source: entry,
  }));

const selectRules = (request: {
  readonly rules: readonly ProjectionRuleInput[];
  readonly origin: SliceOrigin;
}): Outcome<readonly SelectedRule[]> => {
  const selected = gatheredOutcomes({
    outcomes: request.rules.map((input) =>
      listedOutcome({ outcome: createImportableRule({ input, origin: request.origin }) }),
    ),
  });
  if (selected.outcome === "failed") {
    return selected;
  }
  const repeated = findRepeatedRule(mapSelectedToNamespacedRules({ selected: selected.value }));
  return repeated === undefined
    ? selected
    : pieceInvalid({
        pieceRoot: repeated.source.input.pieceRoot,
        detail: `the rule ${repeated.namespace}/${repeated.rule} is already selected from another piece`,
      });
};

const mapSelectedToProjectionRule = (request: {
  readonly selected: SelectedRule;
}): ProjectionRule => {
  const { settings, input } = request.selected;
  return {
    ruleId: `${settings.pluginNamespace}/${settings.rule}`,
    options: readEslintCheckOptions({
      settings,
      edition: input.edition,
      checkOptions: input.checkOptions,
    }),
    pluginNamespace: settings.pluginNamespace,
    rule: settings.rule,
    source:
      settings.reuses === undefined
        ? { kind: "module", pieceRoot: input.pieceRoot, pluginModule: settings.pluginModule }
        : { kind: "reused", reuses: settings.reuses },
  };
};

type StepPorts = {
  readonly path: PathPort;
  readonly platform: ProjectionStepsPlatform;
  readonly coreInstall: (request: { readonly installRoot: AbsolutePath }) => Outcome<CoreInstall>;
};

const createSliceOrigin = (request: {
  readonly ports: StepPorts;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
}): Outcome<SliceOrigin> => {
  const install = request.ports.coreInstall({ installRoot: request.installRoot });
  return install.outcome === "failed"
    ? install
    : {
        outcome: "ok",
        value: {
          path: request.ports.path,
          repoRoot: request.repoRoot,
          installRoot: request.installRoot,
          install: install.value,
        },
      };
};

const createProjectionPlan = (request: {
  readonly request: ProjectionStepsRequest;
  readonly ports: StepPorts;
}): Outcome<SlicedProjection> => {
  const { request: steps } = request;
  const origin = createSliceOrigin({ ...steps, ports: request.ports });
  if (origin.outcome === "failed") {
    return origin;
  }
  const selected = selectRules({ rules: steps.rules, origin: origin.value });
  if (selected.outcome === "failed") {
    return selected;
  }
  const repository = createEslintRepository({ ...request.ports.platform, ...steps });
  return {
    outcome: "ok",
    value: {
      projectionFile: steps.projectionFile,
      settingsFile: steps.settingsFile,
      projectionFiles: repository.projectionFiles,
      rules: selected.value.map((entry) => mapSelectedToProjectionRule({ selected: entry })),
      offBlocks: [],
      origin: origin.value,
      roots: createConfigRoots({
        settingsFile: steps.settingsFile,
        trackedPaths: steps.trackedPaths,
        declared: steps.declaredConfigRoots,
        lookup: repository.configLookup({ trackedPaths: steps.trackedPaths }),
      }),
      trackedPaths: steps.trackedPaths,
    },
  };
};

const readPlannedFiles = (request: {
  readonly request: ProjectionStepsRequest;
  readonly ports: StepPorts;
}): Outcome<readonly RepoPath[]> => {
  const plan = createProjectionPlan(request);
  return plan.outcome === "failed"
    ? plan
    : {
        outcome: "ok",
        value: plan.value.roots.map((root) =>
          mapRootToSlicePath({ root, projectionFile: plan.value.projectionFile }),
        ),
      };
};

export const createNamespacePluginStatements = (request: {
  readonly requested: readonly NamespacePluginRequest[];
  readonly namespaces: readonly NamespaceSources<string>[];
  readonly namespacePluginSpecifier: string;
}): readonly NamespacePluginStatements[] =>
  request.requested.map((requested) => {
    const sources = request.namespaces.find(({ namespace }) => namespace === requested.namespace);
    const rules = sources?.rules ?? [];
    return {
      ...requested,
      ...createNamespacePluginText({
        namespace: requested.namespace,
        importName: requested.importName,
        namespacePluginSpecifier: request.namespacePluginSpecifier,
        specifiers: sources?.sources ?? [],
        rules,
      }),
      rules: rules.map(({ rule }) => rule),
    };
  });

const readNamespacePlugins = (request: {
  readonly request: NamespacePluginsRequest;
  readonly ports: StepPorts;
}): Outcome<readonly NamespacePluginStatements[]> => {
  const plan = createProjectionPlan(request);
  if (plan.outcome === "failed") {
    return plan;
  }
  const importingDirectory = request.ports.path.directoryOf({
    path: createAbsolutePath({ root: request.request.repoRoot, file: request.request.file }),
  });
  if (!isAbsolutePath(importingDirectory)) {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: `the folder of ${request.request.file} is not an absolute path`,
      },
    };
  }
  const namespaces = createNamespaceImports({
    rules: plan.value.rules,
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
  if (namespacePluginSpecifier.outcome === "failed") {
    return namespacePluginSpecifier;
  }
  return {
    outcome: "ok",
    value: createNamespacePluginStatements({
      requested: request.request.requested,
      namespaces: namespaces.value,
      namespacePluginSpecifier: namespacePluginSpecifier.value,
    }),
  };
};

export const createProjectionSteps = (platform: ProjectionStepsPlatform): ProjectionSteps => {
  const ports: StepPorts = {
    path: platform.path,
    platform,
    coreInstall: ({ installRoot }) => coreInstallOf({ ...platform, installRoot }),
  };
  return {
    readPlannedFiles: (request) =>
      Promise.resolve(mapFailureToFailures(readPlannedFiles({ request, ports }))),
    write: (request) => {
      const plan = createProjectionPlan({ request, ports });
      return Promise.resolve(
        mapFailureToFailures(
          plan.outcome === "failed"
            ? plan
            : slicedProjectionWrites({ ...plan.value, offBlocks: request.offBlocks }),
        ),
      );
    },
    readNamespacePlugins: (request) =>
      Promise.resolve(mapFailureToFailures(readNamespacePlugins({ request, ports }))),
  };
};

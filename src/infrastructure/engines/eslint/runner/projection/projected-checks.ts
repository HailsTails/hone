import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { AddressedCheck } from "../../../../../domain/language-layer/check-address-text.ts";
import { qualifiedAddressOf } from "../../../../../domain/language-layer/check-address.ts";
import type { CheckAddress } from "../../../../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import { createRuleSetFacts } from "../../../../../domain/rule-set/rule-set-facts.ts";
import {
  type CheckBinding,
  type LintCheckBinding,
  listReportedSpecifics,
} from "../../../../../domain/runner/check-binding.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type {
  EslintPieceSettings,
  ReusedRuleSource,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { createNamespaceRegistrationRefusal } from "../../../protocol/plugin-settings/plugin-namespace.ts";
import { mapEditionToReachedEdition } from "../../../protocol/plugin-settings/rule-options.ts";
import {
  checkRuleIdOf,
  createEslintRunChecks,
  type PluginCheck,
} from "../hone-plugin/check-rule-id.ts";
import { readEslintCheckOptions, readEslintFolderOptions } from "../pieces/check-options.ts";
import { createBindingFailure, type EslintBinding } from "../pieces/eslint-binding.ts";
import type { ProjectedCheck } from "./checks-projection.ts";
import type { CoreInstall } from "./core-install.ts";
import { type PluginImport, pluginImportOf } from "./projection.ts";

export type ProjectionFailure =
  | Extract<RunnerFailure, { readonly kind: "piece-invalid" }>
  | { readonly kind: "check-unknown"; readonly address: string };

const PLUGIN_EXPORT = "eslint-plugin";

const PLUGIN_SOURCE = "src/eslint-plugin.ts";

const createProjectedRule = (request: {
  readonly check: AddressedCheck;
  readonly ruleSet: CheckBinding["ruleSet"];
  readonly settings: EslintPieceSettings;
  readonly edition: CheckBinding["edition"];
  readonly checkOptions: LintCheckBinding["checkOptions"];
  readonly folderOptions: LintCheckBinding["folderOptions"];
  readonly scope: CheckBinding["scope"];
  readonly reported: ProjectedCheck["reported"];
}): ProjectedCheck => {
  const folderOptions = readEslintFolderOptions(request);
  const projected = {
    ruleSet: request.ruleSet,
    reported: request.reported,
    symptom: request.check.symptom.name,
    check: request.check.name,
    ruleId: checkRuleIdOf({ check: request.check }),
    options: readEslintCheckOptions(request),
    ...(folderOptions.length === 0 ? {} : { folderOptions }),
  };
  const scoped = request.scope === undefined ? projected : { ...projected, scope: request.scope };
  const { reuses } = request.settings;
  return reuses === undefined ? scoped : { ...scoped, reuses };
};

const createPluginSource = (request: {
  readonly binding: LintCheckBinding;
  readonly settings: EslintPieceSettings;
}): NonNullable<ProjectedCheck["plugin"]> => {
  const { settings } = request;
  const source = {
    namespace: settings.pluginNamespace,
    rule: settings.rule,
    pieceRoot: request.binding.pieceRoot,
  };
  return settings.reuses === undefined
    ? { ...source, module: settings.pluginModule }
    : { ...source, reuses: settings.reuses };
};

const createProjectedCheck = (request: {
  readonly eslintBinding: EslintBinding;
  readonly registered: ReadonlyMap<string, CheckAddress & Pick<PluginCheck, "engines">>;
}): Result<readonly ProjectedCheck[], ProjectionFailure> => {
  const { binding, settings } = request.eslintBinding;
  const check = request.registered.get(
    qualifiedAddressOf({ ruleSet: binding.ruleSet, address: binding.address }),
  );
  if (check === undefined) {
    return { outcome: "failed", error: { kind: "check-unknown", address: binding.address } };
  }
  const projected = createProjectedRule({
    check,
    ruleSet: binding.ruleSet,
    settings,
    edition: binding.edition,
    checkOptions: binding.checkOptions,
    folderOptions: binding.folderOptions,
    scope: binding.scope,
    reported: listReportedSpecifics({ binding }),
  });
  const { pluginNamespace, rule } = settings;
  const refusal = createNamespaceRegistrationRefusal({ ruleSet: binding.ruleSet, pluginNamespace });
  if (refusal !== undefined) return createBindingFailure({ binding, fault: refusal });
  if (createRuleSetFacts(binding).checks === "built-in") {
    const sourceEdition = mapEditionToReachedEdition({
      byEdition: settings.reusesByEdition,
      edition: binding.edition,
    });
    return {
      outcome: "ok",
      value: [sourceEdition === undefined ? projected : { ...projected, sourceEdition }],
    };
  }
  return {
    outcome: "ok",
    value: [
      {
        ...projected,
        ruleId: `${pluginNamespace}/${rule}`,
        plugin: createPluginSource({ binding, settings }),
      },
    ],
  };
};

export const createProjectedNamedChecks = (request: {
  readonly checks: readonly (CheckAddress & Pick<PluginCheck, "engines">)[];
  readonly eslintBindings: readonly EslintBinding[];
}): Result<readonly ProjectedCheck[], ProjectionFailure> => {
  const registered = createEslintRunChecks({ checks: request.checks });
  return gatheredOutcomes({
    outcomes: request.eslintBindings.map((eslintBinding) =>
      createProjectedCheck({ eslintBinding, registered }),
    ),
  });
};

export const mapProjectionFailureToRunnerFailure = (request: {
  readonly failure: ProjectionFailure;
}): RunnerFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "piece-invalid":
      return failure;
    case "check-unknown":
      return {
        kind: "tool-failed",
        detail: { kind: "check-not-on-eslint", address: failure.address },
      };
  }
};

export const mapProjectedChecksToReusedSources = (request: {
  readonly projected: readonly ProjectedCheck[];
}): readonly ReusedRuleSource[] => [
  ...new Set(request.projected.flatMap(({ reuses }) => (reuses === undefined ? [] : [reuses]))),
];

export const checksPluginImportOf = (request: {
  readonly path: PathPort;
  readonly importingDirectory: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly install: CoreInstall;
}): PluginImport =>
  request.install.form === "package"
    ? { placement: "importable", specifier: `${request.install.name}/${PLUGIN_EXPORT}` }
    : pluginImportOf({ ...request, pieceRoot: request.installRoot, pluginModule: PLUGIN_SOURCE });

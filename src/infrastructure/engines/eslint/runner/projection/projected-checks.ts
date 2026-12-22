import { z } from "zod";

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
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { eslintPieceSettingsSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import {
  CHECKS_PLUGIN_NAMESPACE,
  checkRuleIdOf,
  createEslintRunChecks,
  ESLINT_MECHANISM,
  type RuledCheck,
} from "../hone-plugin/check-rule-id.ts";
import { readEslintCheckOptions } from "../pieces/check-options.ts";
import type { ProjectedCheck } from "./checks-projection.ts";
import type { CoreInstall } from "./core-install.ts";
import { type PluginImport, pluginImportOf } from "./projection.ts";

export type ProjectionFailure =
  | Extract<PieceFailure, { readonly kind: "piece-invalid" }>
  | { readonly kind: "check-unknown"; readonly address: string };

const PLUGIN_EXPORT = "eslint-plugin";

const PLUGIN_SOURCE = "src/eslint-plugin.ts";

const createProjectedRule = (request: {
  readonly check: AddressedCheck;
  readonly ruleSet: CheckBinding["ruleSet"];
  readonly settings: z.output<typeof eslintPieceSettingsSchema>;
  readonly edition: CheckBinding["edition"];
  readonly checkOptions: LintCheckBinding["checkOptions"];
  readonly scope: CheckBinding["scope"];
  readonly reported: ProjectedCheck["reported"];
}): ProjectedCheck => {
  const projected = {
    ruleSet: request.ruleSet,
    reported: request.reported,
    symptom: request.check.symptom.name,
    check: request.check.name,
    ruleId: checkRuleIdOf({ check: request.check }),
    options: readEslintCheckOptions(request),
  };
  const scoped = request.scope === undefined ? projected : { ...projected, scope: request.scope };
  const { reuses } = request.settings;
  return reuses === undefined ? scoped : { ...scoped, reuses };
};

const createPieceInvalid = (request: {
  readonly binding: LintCheckBinding;
  readonly detail: string;
}): Result<never, ProjectionFailure> => ({
  outcome: "failed",
  error: { kind: "piece-invalid", pieceRoot: request.binding.pieceRoot, detail: request.detail },
});

const createPluginSource = (request: {
  readonly binding: LintCheckBinding;
  readonly settings: z.output<typeof eslintPieceSettingsSchema>;
}): NonNullable<ProjectedCheck["plugin"]> => {
  const { settings } = request;
  if (settings.reuses !== undefined) {
    return { namespace: settings.pluginNamespace, rule: settings.rule, reuses: settings.reuses };
  }
  return {
    namespace: settings.pluginNamespace,
    rule: settings.rule,
    module: settings.pluginModule,
    pieceRoot: request.binding.pieceRoot,
  };
};

const createProjectedCheck = (request: {
  readonly binding: LintCheckBinding;
  readonly registered: ReadonlyMap<string, CheckAddress & Pick<RuledCheck, "engines">>;
}): Result<readonly ProjectedCheck[], ProjectionFailure> => {
  const { binding } = request;
  const settings = eslintPieceSettingsSchema.safeParse(binding.settings);
  if (!settings.success) {
    return createPieceInvalid({ binding, detail: z.prettifyError(settings.error) });
  }
  const check = request.registered.get(
    qualifiedAddressOf({ ruleSet: binding.ruleSet, address: binding.address }),
  );
  if (check === undefined) {
    return { outcome: "failed", error: { kind: "check-unknown", address: binding.address } };
  }
  const projected = createProjectedRule({
    check,
    ruleSet: binding.ruleSet,
    settings: settings.data,
    edition: binding.edition,
    checkOptions: binding.checkOptions,
    scope: binding.scope,
    reported: listReportedSpecifics({ binding }),
  });
  if (createRuleSetFacts(binding).checks === "built-in") {
    return { outcome: "ok", value: [projected] };
  }
  const { pluginNamespace, rule } = settings.data;
  if (pluginNamespace === CHECKS_PLUGIN_NAMESPACE) {
    return createPieceInvalid({
      binding,
      detail: `the plugin namespace ${pluginNamespace} is reserved for Hone's own rules`,
    });
  }
  return {
    outcome: "ok",
    value: [
      {
        ...projected,
        ruleId: `${pluginNamespace}/${rule}`,
        plugin: createPluginSource({ binding, settings: settings.data }),
      },
    ],
  };
};

export const createProjectedNamedChecks = (request: {
  readonly checks: readonly (CheckAddress & Pick<RuledCheck, "engines">)[];
  readonly bindings: readonly CheckBinding[];
}): Result<readonly ProjectedCheck[], ProjectionFailure> => {
  const registered = createEslintRunChecks({ checks: request.checks });
  return gatheredOutcomes({
    outcomes: request.bindings
      .filter((binding): binding is LintCheckBinding => binding.engine === ESLINT_MECHANISM)
      .map((binding) => createProjectedCheck({ binding, registered })),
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
        detail: `${failure.address} names no check that runs on ESLint`,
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

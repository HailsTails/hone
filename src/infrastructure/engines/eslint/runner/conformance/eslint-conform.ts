import { z } from "zod";

import type {
  ModuleLoad,
  ModuleLoaderPort,
} from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckScope } from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import {
  mapFailureToFailures,
  type RunnerFailure,
  type RunnerFailures,
} from "../../../../../domain/runner/runner-failure.ts";
import type { RunnerClause } from "../../../../../domain/runner/runner-module-types.ts";
import type { CaseVerdict } from "../../../../../domain/runner/runner-result-types.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { mapFileToCheckReach } from "../../../protocol/check-scope/source-scope.ts";
import { eslintPieceSettingsSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import type {
  EslintPieceSettings,
  ReusedRuleSource,
  RuleOptions,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { readEslintCheckOptions } from "../pieces/check-options.ts";
import {
  eslintPluginModuleSchema,
  type LoadedEslintPlugin,
} from "../pieces/eslint-plugin-schema.ts";
import { namespaceOwnershipRefusal } from "../pieces/namespace-ownership.ts";
import { mapPiecePluginFailureToText, readPiecePlugin } from "../pieces/piece-plugin.ts";
import { type EslintPort, reservedNamespace } from "../toolchain/eslint-instance.ts";

export type Outcome<Value> = Result<Value, RunnerFailure>;

export type PieceSource =
  | { readonly kind: "module"; readonly modulePath: string }
  | { readonly kind: "reused"; readonly reuses: ReusedRuleSource };

export type ConfiguredClause = {
  readonly clause: RunnerClause;
  readonly settings: EslintPieceSettings;
  readonly ruleId: string;
  readonly source: PieceSource;
};

export type ParsedPlugin = Result<LoadedEslintPlugin, { readonly detail: string }>;

export const pieceInvalid = (request: {
  readonly pieceRoot: string;
  readonly detail: string;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } => ({
  outcome: "failed",
  error: { kind: "piece-invalid", pieceRoot: request.pieceRoot, detail: request.detail },
});

export const configuredClause = (request: {
  readonly clause: RunnerClause;
  readonly path: PathPort;
}): Outcome<ConfiguredClause> => {
  const settings = eslintPieceSettingsSchema.safeParse(request.clause.settings);
  if (!settings.success) {
    return pieceInvalid({
      pieceRoot: request.clause.pieceRoot,
      detail: z.prettifyError(settings.error),
    });
  }
  const refusal = namespaceOwnershipRefusal({
    address: request.clause.address,
    pluginNamespace: settings.data.pluginNamespace,
  });
  if (refusal !== undefined) {
    return pieceInvalid({ pieceRoot: request.clause.pieceRoot, detail: refusal });
  }
  if (settings.data.pluginNamespace === reservedNamespace) {
    return pieceInvalid({
      pieceRoot: request.clause.pieceRoot,
      detail: `the plugin namespace ${reservedNamespace} is reserved for ${TOOL_IDENTITY.command}'s own rules`,
    });
  }
  return {
    outcome: "ok",
    value: {
      clause: request.clause,
      settings: settings.data,
      ruleId: `${settings.data.pluginNamespace}/${settings.data.rule}`,
      source:
        settings.data.reuses === undefined
          ? {
              kind: "module",
              modulePath: request.path.join({
                segments: [request.clause.pieceRoot, settings.data.pluginModule],
              }),
            }
          : { kind: "reused", reuses: settings.data.reuses },
    },
  };
};

export const parsedPluginOf = (request: { readonly loaded: ModuleLoad }): ParsedPlugin => {
  if (request.loaded.outcome === "failed") {
    return { outcome: "failed", error: { detail: request.loaded.error.detail } };
  }
  const parsed = eslintPluginModuleSchema.safeParse(request.loaded.value);
  if (!parsed.success) {
    return { outcome: "failed", error: { detail: z.prettifyError(parsed.error) } };
  }
  return { outcome: "ok", value: parsed.data.default };
};

const lintedSourceCases = async (request: {
  readonly selected: Outcome<{
    readonly plugin: LoadedEslintPlugin;
    readonly settings: EslintPieceSettings;
  }>;
  readonly cwd: AbsolutePath;
  readonly cases: readonly SourceCase[];
  readonly scope: CheckScope | undefined;
  readonly options: RuleOptions;
  readonly eslint: Pick<EslintPort, "lintSourceCases">;
}): Promise<Outcome<readonly CaseVerdict[]>> => {
  if (request.selected.outcome === "failed") {
    return request.selected;
  }
  const reach = Map.groupBy(request.cases, (sourceCase) =>
    mapFileToCheckReach({
      file: sourceCase.fileName,
      testFiles: DEFAULT_TEST_FILES,
      scope: request.scope,
    }),
  );
  const linted = await request.eslint.lintSourceCases({
    cwd: request.cwd,
    plugin: request.selected.value.plugin,
    pluginNamespace: request.selected.value.settings.pluginNamespace,
    rule: request.selected.value.settings.rule,
    options: request.options,
    cases: reach.get("reached") ?? [],
  });
  if (linted.outcome === "failed") return linted;
  const outside = (reach.get("outside") ?? []).map((sourceCase) => ({
    caseName: sourceCase.name,
    flaggedLines: [],
  }));
  return { outcome: "ok", value: [...linted.value, ...outside] };
};

export const conformedNamedCases = async (request: {
  readonly binding: CheckBinding;
  readonly cases: readonly SourceCase[];
  readonly path: PathPort;
  readonly eslint: Pick<EslintPort, "lintSourceCases" | "reusedRuleSources">;
  readonly modules: ModuleLoaderPort;
}): Promise<Result<readonly CaseVerdict[], RunnerFailures>> => {
  const { binding } = request;
  if (binding.engine !== "eslint") {
    return mapFailureToFailures(
      pieceInvalid({ pieceRoot: binding.pieceRoot, detail: "Expected an ESLint check" }),
    );
  }
  const settings = eslintPieceSettingsSchema.safeParse(binding.settings);
  if (!settings.success) {
    return mapFailureToFailures(
      pieceInvalid({ pieceRoot: binding.pieceRoot, detail: z.prettifyError(settings.error) }),
    );
  }
  const cwd = absolutePathSchema.safeParse(binding.pieceRoot);
  if (!cwd.success) {
    return mapFailureToFailures(
      pieceInvalid({ pieceRoot: binding.pieceRoot, detail: z.prettifyError(cwd.error) }),
    );
  }
  const reusedRules = await request.eslint.reusedRuleSources.read({
    sources: settings.data.reuses === undefined ? [] : [settings.data.reuses],
  });
  if (reusedRules.outcome === "failed") return reusedRules;
  const plugin = await readPiecePlugin({
    ...request,
    reusedRules: reusedRules.value,
    settings: settings.data,
    pieceRoot: binding.pieceRoot,
  });
  if (plugin.outcome === "failed") {
    return mapFailureToFailures(
      pieceInvalid({
        pieceRoot: binding.pieceRoot,
        detail: mapPiecePluginFailureToText({ failure: plugin.error }),
      }),
    );
  }
  if (!Object.hasOwn(plugin.value.rules, settings.data.rule)) {
    return mapFailureToFailures(
      pieceInvalid({
        pieceRoot: binding.pieceRoot,
        detail: `the plugin has no rule named ${settings.data.rule}`,
      }),
    );
  }
  return lintedSourceCases({
    selected: { outcome: "ok", value: { plugin: plugin.value, settings: settings.data } },
    cwd: cwd.data,
    options: readEslintCheckOptions({
      settings: settings.data,
      edition: binding.edition,
      checkOptions: binding.checkOptions,
    }),
    cases: request.cases,
    scope: binding.scope,
    eslint: request.eslint,
  }).then(mapFailureToFailures);
};

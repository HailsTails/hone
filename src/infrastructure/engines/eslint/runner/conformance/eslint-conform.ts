import { z } from "zod";

import type {
  ModuleLoad,
  ModuleLoaderPort,
} from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { CaseVerdict } from "../../../../../domain/runner/runner-result-types.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { eslintPieceSettingsSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import type {
  EslintPieceSettings,
  RuleOptions,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { readEslintCheckOptions } from "../pieces/check-options.ts";
import {
  eslintPluginModuleSchema,
  type LoadedEslintPlugin,
} from "../pieces/eslint-plugin-schema.ts";
import { mapPiecePluginFailureToText, readPiecePlugin } from "../pieces/piece-plugin.ts";
import { mapPieceSettingsToReusedSources } from "../pieces/requested-sources.ts";
import type { EslintPort } from "../toolchain/eslint-instance.ts";

export type Outcome<Value> = Result<Value, RunnerFailure>;

export type ParsedPlugin = Result<LoadedEslintPlugin, { readonly detail: string }>;

export const pieceInvalid = (request: {
  readonly pieceRoot: string;
  readonly detail: string;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } => ({
  outcome: "failed",
  error: { kind: "piece-invalid", pieceRoot: request.pieceRoot, detail: request.detail },
});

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

const lintedSourceCases = (request: {
  readonly selected: Outcome<{
    readonly plugin: LoadedEslintPlugin;
    readonly settings: EslintPieceSettings;
  }>;
  readonly cwd: AbsolutePath;
  readonly cases: readonly SourceCase[];
  readonly options: RuleOptions;
  readonly eslint: Pick<EslintPort, "lintSourceCases">;
}): Promise<Outcome<readonly CaseVerdict[]>> => {
  if (request.selected.outcome === "failed") {
    return Promise.resolve(request.selected);
  }
  return request.eslint.lintSourceCases({
    cwd: request.cwd,
    plugin: request.selected.value.plugin,
    pluginNamespace: request.selected.value.settings.pluginNamespace,
    rule: request.selected.value.settings.rule,
    options: request.options,
    cases: request.cases,
  });
};

export const conformedNamedCases = async (request: {
  readonly binding: CheckBinding;
  readonly cases: readonly SourceCase[];
  readonly path: PathPort;
  readonly eslint: Pick<EslintPort, "lintSourceCases" | "reusedRuleSources">;
  readonly modules: ModuleLoaderPort;
}): Promise<Outcome<readonly CaseVerdict[]>> => {
  const { binding } = request;
  if (binding.engine !== "eslint") {
    return pieceInvalid({ pieceRoot: binding.pieceRoot, detail: "Expected an ESLint check" });
  }
  const settings = eslintPieceSettingsSchema.safeParse(binding.settings);
  if (!settings.success) {
    return pieceInvalid({ pieceRoot: binding.pieceRoot, detail: z.prettifyError(settings.error) });
  }
  const cwd = absolutePathSchema.safeParse(binding.pieceRoot);
  if (!cwd.success) {
    return pieceInvalid({ pieceRoot: binding.pieceRoot, detail: z.prettifyError(cwd.error) });
  }
  const reusedRules = await request.eslint.reusedRuleSources.read({
    sources: mapPieceSettingsToReusedSources({ settings: [settings.data] }),
  });
  if (reusedRules.outcome === "failed") return reusedRules;
  const plugin = await readPiecePlugin({
    ...request,
    reusedRules: reusedRules.value,
    settings: settings.data,
    pieceRoot: binding.pieceRoot,
  });
  if (plugin.outcome === "failed") {
    return pieceInvalid({
      pieceRoot: binding.pieceRoot,
      detail: mapPiecePluginFailureToText({ failure: plugin.error }),
    });
  }
  if (!Object.hasOwn(plugin.value.rules, settings.data.rule)) {
    return pieceInvalid({
      pieceRoot: binding.pieceRoot,
      detail: `the plugin has no rule named ${settings.data.rule}`,
    });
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
    eslint: request.eslint,
  });
};

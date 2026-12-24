import { z } from "zod";

import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { EslintPieceSettings } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { eslintPluginModuleSchema, type LoadedEslintPlugin } from "./eslint-plugin-schema.ts";
import { mapReusedRuleFailureToText } from "./reused-rule-failure-text.ts";
import type { ReusedRuleFailure, ReusedRulePort } from "./reused-rule-port.ts";

export type PiecePluginFailure =
  | { readonly kind: "plugin-unloadable"; readonly path: string; readonly detail: string }
  | { readonly kind: "plugin-invalid"; readonly pluginModule: string; readonly detail: string }
  | ReusedRuleFailure;

export type PiecePluginSources = {
  readonly path: PathPort;
  readonly modules: ModuleLoaderPort;
  readonly reusedRules: ReusedRulePort;
};

export const readPiecePlugin = async (
  request: PiecePluginSources & {
    readonly settings: EslintPieceSettings;
    readonly pieceRoot: string;
  },
): Promise<Result<LoadedEslintPlugin, PiecePluginFailure>> => {
  const { settings } = request;
  if (settings.reuses !== undefined) {
    const rule = request.reusedRules.read({ reuses: settings.reuses, rule: settings.rule });
    return rule.outcome === "failed"
      ? rule
      : { outcome: "ok", value: { rules: { [settings.rule]: rule.value } } };
  }
  const path = request.path.join({ segments: [request.pieceRoot, settings.pluginModule] });
  const loaded = await request.modules.load({ path });
  if (loaded.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "plugin-unloadable", path: loaded.error.path, detail: loaded.error.detail },
    };
  }
  const plugin = eslintPluginModuleSchema.safeParse(loaded.value);
  return plugin.success
    ? { outcome: "ok", value: plugin.data.default }
    : {
        outcome: "failed",
        error: {
          kind: "plugin-invalid",
          pluginModule: settings.pluginModule,
          detail: z.prettifyError(plugin.error),
        },
      };
};

export const mapPiecePluginFailureToText = (request: {
  readonly failure: PiecePluginFailure;
}): string => {
  const { failure } = request;
  switch (failure.kind) {
    case "plugin-unloadable":
      return `the plugin module ${failure.path} cannot be loaded: ${failure.detail}`;
    case "plugin-invalid":
      return `the plugin module ${failure.pluginModule} is not an ESLint plugin: ${failure.detail}`;
    case "rule-missing":
    case "source-unread":
    case "rule-needs-types":
      return mapReusedRuleFailureToText({ failure });
  }
};

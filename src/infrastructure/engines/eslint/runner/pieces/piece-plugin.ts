import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { PluginModuleFault } from "../../../../../domain/runner/piece-fault.ts";
import { readDocumentFields } from "../../../../content-files/document-fields.ts";
import type { EslintPieceSettings } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { eslintPluginModuleSchema, type LoadedEslintPlugin } from "./eslint-plugin-schema.ts";
import type { ReusedRuleFailure, ReusedRulePort } from "./reused-rule-port.ts";

export type PiecePluginFailure = PluginModuleFault | ReusedRuleFailure;

export type PiecePluginSources = {
  readonly path: PathPort;
  readonly modules: ModuleLoaderPort;
  readonly reusedRules: ReusedRulePort;
};

export type PiecePluginRequest = PiecePluginSources & {
  readonly settings: EslintPieceSettings;
  readonly pieceRoot: string;
};

export const readPluginModule = async (request: {
  readonly modules: ModuleLoaderPort;
  readonly path: string;
}): Promise<Result<LoadedEslintPlugin, PluginModuleFault>> => {
  const { path } = request;
  const loaded = await request.modules.load({ path });
  if (loaded.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "plugin-unloadable", path: loaded.error.path, detail: loaded.error.detail },
    };
  }
  const plugin = readDocumentFields({ schema: eslintPluginModuleSchema, document: loaded.value });
  return plugin.outcome === "ok"
    ? { outcome: "ok", value: plugin.value.default }
    : { outcome: "failed", error: { kind: "plugin-invalid", path, fields: plugin.error } };
};

export const readPiecePlugin = async (
  request: PiecePluginRequest,
): Promise<Result<LoadedEslintPlugin, PiecePluginFailure>> => {
  const { settings } = request;
  if (settings.reuses !== undefined) {
    const rule = request.reusedRules.read({ reuses: settings.reuses, rule: settings.rule });
    return rule.outcome === "failed"
      ? rule
      : { outcome: "ok", value: { rules: { [settings.rule]: rule.value } } };
  }
  return readPluginModule({
    modules: request.modules,
    path: request.path.join({ segments: [request.pieceRoot, settings.pluginModule] }),
  });
};

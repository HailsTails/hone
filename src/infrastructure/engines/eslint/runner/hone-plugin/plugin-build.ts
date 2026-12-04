import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { runLoadFailureLine } from "../../../../printed-report/load-failures/load-failure-lines.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import { installedEslintBoundary } from "../toolchain/eslint-toolchain.ts";
import type { PluginCheck } from "./check-rule-id.ts";
import type { ChecksPlugin } from "./checks-plugin.ts";
import { honePluginAt, honePluginFailureText } from "./hone-plugin.ts";

const EVERY_SOURCE: readonly ReusedRuleSource[] = ["eslint", "typescript-eslint"];

const HONE_HELD_SOURCES: readonly ReusedRuleSource[] = ["eslint"];

const readAvailableReusedRules = (
  port: ReusedRuleSourcesPort,
): Promise<Result<ReusedRulePort, RunnerFailure>> =>
  port
    .read({ sources: EVERY_SOURCE })
    .then((read) => (read.outcome === "ok" ? read : port.read({ sources: HONE_HELD_SOURCES })));

const mapRunnerFailureToText = (failure: RunnerFailure): string =>
  runLoadFailureLine({
    failure: {
      kind: "engine-failed",
      engine: { named: "mechanism", mechanism: "eslint" },
      failure,
    },
    upgradeCommand: undefined,
  });

export const createPluginAt = async (request: {
  readonly checks: readonly PluginCheck[];
  readonly installRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly modules: ModuleLoaderPort;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
}): Promise<Result<ChecksPlugin, string>> => {
  const boundary = await installedEslintBoundary();
  if (boundary.outcome === "failed") {
    return boundary;
  }
  const reusedRules = await readAvailableReusedRules(request.reusedRuleSources);
  if (reusedRules.outcome === "failed") {
    return { outcome: "failed", error: mapRunnerFailureToText(reusedRules.error) };
  }
  const plugin = await honePluginAt({
    ...request,
    boundary: boundary.value,
    reusedRules: reusedRules.value,
  });
  return plugin.outcome === "failed"
    ? { outcome: "failed", error: honePluginFailureText({ failure: plugin.error }) }
    : plugin;
};

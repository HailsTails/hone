import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { moduleExtensionOf } from "../../../../../application/ports/host/module-extension.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { LoadFailure } from "../../../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { installFormOf } from "../../../../node/modules/install-layout.ts";
import {
  REUSED_RULE_SOURCES,
  type ReusedRuleSource,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { NOT_INSTALLED } from "../../../protocol/toolchain/toolchain-requirement.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import { createSourcelessRulePort } from "../pieces/rule-without-source.ts";
import { loadInstalledEslintBoundary } from "../toolchain/eslint-boundary-load.ts";
import { createInstalledReusedRulePeers } from "../toolchain/installed-reused-rules.ts";
import { createReusedRuleSourcesPort } from "../toolchain/reused-rule-sources.ts";
import { ESLINT_MECHANISM, type PluginCheck } from "./check-rule-id.ts";
import type { ChecksPlugin } from "./checks-plugin.ts";
import { honePluginAt, honePluginFailureText } from "./hone-plugin.ts";

type PluginBuildRequest = {
  readonly checks: readonly PluginCheck[];
  readonly installRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly modules: ModuleLoaderPort;
};

const HONE_HELD_SOURCES: readonly ReusedRuleSource[] = ["eslint"];

type SourcesFallback = "hone-held-sources" | "none";

const mapReadFailureToFallback = (failure: RunnerFailure): SourcesFallback =>
  failure.kind === "toolchain-unavailable" &&
  failure.peers.every((peer) => peer.found === NOT_INSTALLED)
    ? "hone-held-sources"
    : "none";

const readAvailableSources = async (
  port: ReusedRuleSourcesPort,
): Promise<Result<ReusedRulePort, RunnerFailure>> => {
  const read = await port.read({ sources: REUSED_RULE_SOURCES });
  if (read.outcome === "ok" || mapReadFailureToFallback(read.error) === "none") {
    return read;
  }
  const held = await port.read({ sources: HONE_HELD_SOURCES });
  return held.outcome === "failed"
    ? held
    : { outcome: "ok", value: createSourcelessRulePort(held.value) };
};

const createBuildFailure = (failure: RunnerFailure): Result<never, LoadFailure> => ({
  outcome: "failed",
  error: { kind: "runner-failed", mechanism: ESLINT_MECHANISM, failure },
});

export const createPluginWith = async (
  request: PluginBuildRequest & { readonly reusedRuleSources: ReusedRuleSourcesPort },
): Promise<Result<ChecksPlugin, LoadFailure>> => {
  const boundary = await loadInstalledEslintBoundary();
  if (boundary.outcome === "failed") {
    return createBuildFailure({ kind: "tool-failed", detail: boundary.error });
  }
  const reusedRules = await readAvailableSources(request.reusedRuleSources);
  if (reusedRules.outcome === "failed") {
    return createBuildFailure(reusedRules.error);
  }
  const plugin = await honePluginAt({
    ...request,
    boundary: boundary.value,
    reusedRulesFor: () => reusedRules.value,
  });
  return plugin.outcome === "failed"
    ? createBuildFailure({
        kind: "tool-failed",
        detail: honePluginFailureText({ failure: plugin.error }),
      })
    : plugin;
};

export const createPluginAt = (
  request: PluginBuildRequest,
): Promise<Result<ChecksPlugin, LoadFailure>> =>
  createPluginWith({
    ...request,
    reusedRuleSources: createReusedRuleSourcesPort(
      createInstalledReusedRulePeers({
        installRoot: request.installRoot,
        installForm: installFormOf({
          moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
        }),
      }),
    ),
  });

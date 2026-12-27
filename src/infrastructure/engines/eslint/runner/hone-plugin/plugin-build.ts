import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { moduleExtensionOf } from "../../../../../application/ports/host/module-extension.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { EngineFailure } from "../../../../../domain/runner/engine-failure.ts";
import type { RunnerFailures } from "../../../../../domain/runner/runner-failure.ts";
import { installFormOf } from "../../../../node/modules/install-layout.ts";
import {
  REUSED_RULE_SOURCES,
  type ReusedRuleSource,
} from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import { createSourcelessRulePort } from "../pieces/rule-without-source.ts";
import {
  type LoadBoundary,
  loadInstalledEslintBoundary,
} from "../toolchain/eslint-boundary-load.ts";
import { createInstalledReusedRulePeers } from "../toolchain/installed-reused-rules.ts";
import { createReusedRuleSourcesPort } from "../toolchain/reused-rule-sources.ts";
import { ESLINT_ENGINE, type PluginCheck } from "./check-rule-id.ts";
import type { EditionedChecksPlugin } from "./checks-plugin.ts";
import { buildHonePluginWithEditions } from "./hone-plugin.ts";

type PluginBuildRequest = {
  readonly checks: readonly PluginCheck[];
  readonly installRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly modules: ModuleLoaderPort;
};

const HONE_HELD_SOURCES: readonly ReusedRuleSource[] = ["eslint"];

type SourcesFallback = "hone-held-sources" | "none";

const mapReadFailureToFallback = (failures: RunnerFailures): SourcesFallback =>
  failures.every(
    (failure) =>
      failure.kind === "toolchain-unavailable" &&
      failure.peers.every((peer) => peer.found.state === "not-installed"),
  )
    ? "hone-held-sources"
    : "none";

const readAvailableSources = async (
  port: ReusedRuleSourcesPort,
): Promise<Result<ReusedRulePort, RunnerFailures>> => {
  const read = await port.read({ sources: REUSED_RULE_SOURCES });
  if (read.outcome === "ok" || mapReadFailureToFallback(read.error) === "none") {
    return read;
  }
  const held = await port.read({ sources: HONE_HELD_SOURCES });
  return held.outcome === "failed"
    ? held
    : { outcome: "ok", value: createSourcelessRulePort(held.value) };
};

const createBuildFailure = (failures: RunnerFailures): Result<never, EngineFailure> => ({
  outcome: "failed",
  error: { kind: "engine-failed", engine: ESLINT_ENGINE, failures },
});

export const createPluginWith = async (
  request: PluginBuildRequest & {
    readonly loadBoundary: LoadBoundary;
    readonly reusedRuleSources: ReusedRuleSourcesPort;
  },
): Promise<Result<EditionedChecksPlugin, EngineFailure>> => {
  const boundary = await request.loadBoundary();
  if (boundary.outcome === "failed") {
    return createBuildFailure([{ kind: "tool-failed", detail: boundary.error }]);
  }
  const reusedRules = await readAvailableSources(request.reusedRuleSources);
  if (reusedRules.outcome === "failed") {
    return createBuildFailure(reusedRules.error);
  }
  const plugin = await buildHonePluginWithEditions({
    ...request,
    reusedRulesFor: () => reusedRules.value,
  });
  return plugin.outcome === "failed"
    ? createBuildFailure([{ kind: "tool-failed", detail: plugin.error }])
    : plugin;
};

export const createPluginAt = (
  request: PluginBuildRequest,
): Promise<Result<EditionedChecksPlugin, EngineFailure>> =>
  createPluginWith({
    ...request,
    loadBoundary: loadInstalledEslintBoundary,
    reusedRuleSources: createReusedRuleSourcesPort(
      createInstalledReusedRulePeers({
        installRoot: request.installRoot,
        installForm: installFormOf({
          moduleExtension: moduleExtensionOf({ moduleUrl: import.meta.url }),
        }),
      }),
    ),
  });

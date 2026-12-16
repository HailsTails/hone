import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { moduleExtensionOf } from "../../../../../application/ports/host/module-extension.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { installFormOf } from "../../../../node/modules/install-layout.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { NOT_INSTALLED } from "../../../protocol/toolchain/toolchain-requirement.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import { loadInstalledEslintBoundary } from "../toolchain/eslint-boundary-load.ts";
import { createInstalledReusedRulePeers } from "../toolchain/installed-reused-rules.ts";
import { createReusedRuleSourcesPort } from "../toolchain/reused-rule-sources.ts";
import type { PluginCheck } from "./check-rule-id.ts";
import type { ChecksPlugin } from "./checks-plugin.ts";
import { createHonePlugin, honePluginFailureText } from "./hone-plugin.ts";

type PluginBuildRequest = {
  readonly checks: readonly PluginCheck[];
  readonly installRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly modules: ModuleLoaderPort;
};

const EVERY_SOURCE: readonly ReusedRuleSource[] = ["eslint", "typescript-eslint"];

const HONE_HELD_SOURCES: readonly ReusedRuleSource[] = ["eslint"];

type SourcesFallback = "hone-held-sources" | "none";

const mapReadFailureToFallback = (failure: RunnerFailure): SourcesFallback =>
  failure.kind === "toolchain-unavailable" &&
  failure.peers.every((peer) => peer.found === NOT_INSTALLED)
    ? "hone-held-sources"
    : "none";

const readAvailableSources = (
  port: ReusedRuleSourcesPort,
): Promise<Result<ReusedRulePort, RunnerFailure>> =>
  port
    .read({ sources: EVERY_SOURCE })
    .then((read) =>
      read.outcome === "failed" && mapReadFailureToFallback(read.error) === "hone-held-sources"
        ? port.read({ sources: HONE_HELD_SOURCES })
        : read,
    );

const REUSED_RULES_UNREADABLE = "the reused ESLint rules cannot be read";

const mapReusedRulesFailureToText = (failure: RunnerFailure): string => {
  if (failure.kind === "toolchain-unavailable") {
    return `${REUSED_RULES_UNREADABLE}: ${failure.peers.map((peer) => `${peer.packageName} found ${peer.found}, supported ${peer.supported}`).join("; ")}`;
  }
  if (failure.kind === "toolchain-shadowed") {
    return `${REUSED_RULES_UNREADABLE}: ${failure.packageName} resolves from ${failure.location}, inside ${failure.installRoot}`;
  }
  if (failure.kind === "pieces-on-old-names") {
    return `${REUSED_RULES_UNREADABLE}: ${failure.kind}: ${failure.pieces.map(({ pieceRoot }) => pieceRoot).join(", ")}`;
  }
  return `${REUSED_RULES_UNREADABLE}: ${failure.kind}: ${failure.detail}`;
};

export const createPluginWith = async (
  request: PluginBuildRequest & { readonly reusedRuleSources: ReusedRuleSourcesPort },
): Promise<Result<ChecksPlugin, string>> => {
  const boundary = await loadInstalledEslintBoundary();
  if (boundary.outcome === "failed") {
    return boundary;
  }
  const reusedRules = await readAvailableSources(request.reusedRuleSources);
  if (reusedRules.outcome === "failed") {
    return { outcome: "failed", error: mapReusedRulesFailureToText(reusedRules.error) };
  }
  const plugin = await createHonePlugin({
    ...request,
    boundary: boundary.value,
    reusedRules: reusedRules.value,
  });
  return plugin.outcome === "failed"
    ? { outcome: "failed", error: honePluginFailureText({ failure: plugin.error }) }
    : plugin;
};

export const createInstalledPlugin = (
  request: PluginBuildRequest,
): Promise<Result<ChecksPlugin, string>> =>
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

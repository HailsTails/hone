import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import {
  mapTextToCheckNames,
  mapCheckToAddressText,
} from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { HonePluginFault } from "../../../../../domain/runner/tool-fault.ts";
import { namedPiecePathOf, readNamedPiece } from "../../../named-piece.ts";
import { createEslintPieceSettings } from "../pieces/eslint-piece-settings.ts";
import { type PiecePluginSources, readPiecePlugin } from "../pieces/piece-plugin.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import { createSourcelessRulePort } from "../pieces/rule-without-source.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import {
  checkRuleIdOf,
  ESLINT_MECHANISM,
  type PluginCheck,
  mapCheckToEslintRun,
} from "./check-rule-id.ts";
import { type ChecksPlugin, createChecksPlugin, type PieceSource } from "./checks-plugin.ts";

export type HonePluginSources = Omit<PiecePluginSources, "reusedRules"> & {
  readonly checks: readonly PluginCheck[];
  readonly reusedRulesFor: (check: PluginCheck) => ReusedRulePort;
  readonly installRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly boundary: EslintMajorBoundary;
};

type Built<Value> = Result<Value, HonePluginFault>;

const readPieceSource = async (
  request: HonePluginSources & { readonly check: PluginCheck },
): Promise<Built<PieceSource>> => {
  const { check, installRoot } = request;
  const names = mapTextToCheckNames({ text: mapCheckToAddressText({ check }) });
  if (names === undefined) {
    return {
      outcome: "failed",
      error: { kind: "check-rule-missing", ruleId: checkRuleIdOf({ check }) },
    };
  }
  const location = { ...request, ...names, mechanism: ESLINT_MECHANISM, ruleSetRoot: installRoot };
  const pieceFile = namedPiecePathOf(location);
  const piece = readNamedPiece(location);
  if (piece.outcome === "failed") {
    const { error } = piece;
    switch (error.kind) {
      case "file-malformed":
        return {
          outcome: "failed",
          error: { kind: "piece-unbuilt", pieceFile, fault: error.detail },
        };
      case "file-unreadable":
        return {
          outcome: "failed",
          error: { kind: "piece-unreadable", pieceFile, detail: error.detail },
        };
      case "piece-missing":
        return {
          outcome: "failed",
          error: { kind: "check-rule-missing", ruleId: checkRuleIdOf({ check }) },
        };
    }
  }
  const settings = createEslintPieceSettings({ settings: piece.value.settings });
  if (settings.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "piece-unbuilt",
        pieceFile,
        fault: settings.error,
      },
    };
  }
  const plugin = await readPiecePlugin({
    ...request,
    reusedRules: request.reusedRulesFor(check),
    settings: settings.value,
    pieceRoot: piece.value.pieceRoot,
  });
  return plugin.outcome === "failed"
    ? { outcome: "failed", error: { kind: "piece-unbuilt", pieceFile, fault: plugin.error } }
    : {
        outcome: "ok",
        value: { check, pieceFile, ruleName: settings.value.rule, plugin: plugin.value },
      };
};

export const mapSelectionToReusedRules = (request: {
  readonly selectedRuleIds: ReadonlySet<string>;
  readonly reusedRules: ReusedRulePort;
}): HonePluginSources["reusedRulesFor"] => {
  const unselectedRules = createSourcelessRulePort(request.reusedRules);
  return (check) =>
    request.selectedRuleIds.has(checkRuleIdOf({ check })) ? request.reusedRules : unselectedRules;
};

export const buildHonePlugin = async (request: HonePluginSources): Promise<Built<ChecksPlugin>> => {
  const eslint = request.checks.filter((check) => mapCheckToEslintRun({ check }) === "eslint");
  const sources = gatheredOutcomes({
    outcomes: await Promise.all(
      eslint.map(async (check) =>
        listedOutcome({ outcome: await readPieceSource({ ...request, check }) }),
      ),
    ),
  });
  return sources.outcome === "failed"
    ? sources
    : createChecksPlugin({ sources: sources.value, boundary: request.boundary });
};

import { z } from "zod";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import {
  mapTextToCheckNames,
  mapCheckToAddressText,
} from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckSettingDeclarationRefusal } from "../../../../../domain/settings/clause-settings/check-setting-refusal.ts";
import { namedPiecePathOf, readNamedPiece } from "../../../named-piece.ts";
import { eslintPieceSettingsSchema } from "../../../protocol/plugin-settings/eslint-piece-settings-schema.ts";
import {
  type PiecePluginFailure,
  type PiecePluginSources,
  readPiecePlugin,
} from "../pieces/piece-plugin.ts";
import { mapReusedRuleFailureToText } from "../pieces/reused-rule-failure-text.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import { createSourcelessRulePort } from "../pieces/rule-without-source.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import {
  checkRuleIdOf,
  ESLINT_MECHANISM,
  type PluginCheck,
  mapCheckToEslintRun,
} from "./check-rule-id.ts";
import {
  type ChecksPlugin,
  type ChecksPluginFailure,
  checksPluginOf,
  type PieceSource,
} from "./checks-plugin.ts";

export type HonePluginSources = Omit<PiecePluginSources, "reusedRules"> & {
  readonly checks: readonly PluginCheck[];
  readonly reusedRulesFor: (check: PluginCheck) => ReusedRulePort;
  readonly installRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly boundary: EslintMajorBoundary;
};

export type HonePluginFailure =
  | ChecksPluginFailure
  | { readonly kind: "piece-unreadable"; readonly pieceFile: string; readonly detail: string }
  | (PiecePluginFailure & { readonly pieceFile: string });

type Built<Value> = Result<Value, HonePluginFailure>;

const pieceSourceOf = async (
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
          error:
            error.detail.kind === "setting-declaration-refused"
              ? { kind: "piece-settings-refused", pieceFile, refusal: error.detail.refusal }
              : { kind: "piece-source-invalid", pieceFile, detail: error.detail.text },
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
  const settings = eslintPieceSettingsSchema.safeParse(piece.value.settings);
  if (!settings.success) {
    return {
      outcome: "failed",
      error: { kind: "piece-source-invalid", pieceFile, detail: z.prettifyError(settings.error) },
    };
  }
  const plugin = await readPiecePlugin({
    ...request,
    reusedRules: request.reusedRulesFor(check),
    settings: settings.data,
    pieceRoot: piece.value.pieceRoot,
  });
  return plugin.outcome === "failed"
    ? { outcome: "failed", error: { ...plugin.error, pieceFile } }
    : {
        outcome: "ok",
        value: { check, pieceFile, ruleName: settings.data.rule, plugin: plugin.value },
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

export const honePluginAt = async (request: HonePluginSources): Promise<Built<ChecksPlugin>> => {
  const eslint = request.checks.filter((check) => mapCheckToEslintRun({ check }) === "eslint");
  const sources = gatheredOutcomes({
    outcomes: await Promise.all(
      eslint.map(async (check) =>
        listedOutcome({ outcome: await pieceSourceOf({ ...request, check }) }),
      ),
    ),
  });
  return sources.outcome === "failed"
    ? sources
    : checksPluginOf({ sources: sources.value, boundary: request.boundary });
};

const mapDeclarationRefusalToSetting = (request: {
  readonly refusal: CheckSettingDeclarationRefusal;
}): string =>
  request.refusal.kind === "default-refused"
    ? request.refusal.refusal.setting
    : request.refusal.setting;

export const honePluginFailureText = (request: { readonly failure: HonePluginFailure }): string => {
  const failure = request.failure;
  switch (failure.kind) {
    case "piece-unreadable":
      return `the piece ${failure.pieceFile} cannot be read: ${failure.detail}`;
    case "piece-source-invalid":
      return `the piece ${failure.pieceFile} is not an ESLint piece: ${failure.detail}`;
    case "piece-settings-refused":
      return `the piece ${failure.pieceFile} declares its check setting ${mapDeclarationRefusalToSetting({ refusal: failure.refusal })} in a form Hone refuses: ${failure.refusal.kind}`;
    case "plugin-unloadable":
      return `the plugin module ${failure.path} cannot be loaded: ${failure.detail}`;
    case "plugin-invalid":
      return `the plugin module ${failure.pluginModule} of the piece ${failure.pieceFile} is not an ESLint plugin: ${failure.detail}`;
    case "rule-missing":
    case "source-unread":
      return `the piece ${failure.pieceFile} cannot be built: ${mapReusedRuleFailureToText({ failure })}`;
    case "piece-rule-missing":
      return `the piece ${failure.pieceFile} runs the rule ${failure.rule}, which its plugin module does not hold`;
    case "check-rule-missing":
      return `the check ${failure.ruleId} runs on ESLint, but no piece of this install holds its rule`;
  }
};

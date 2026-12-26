import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import {
  mapTextToCheckNames,
  mapCheckToAddressText,
} from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { Edition } from "../../../../../domain/rule-set/edition-types.ts";
import { createRuleSetFacts } from "../../../../../domain/rule-set/rule-set-facts.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CheckSettingDeclarationRefusal } from "../../../../../domain/settings/clause-settings/check-setting-refusal.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
import { namedPiecePathOf, readNamedPiece } from "../../../named-piece.ts";
import { createEslintPieceSettings } from "../pieces/eslint-piece-settings.ts";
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
  type EditionedChecksPlugin,
  type EditionRules,
  type PieceSource,
} from "./checks-plugin.ts";

export type HonePluginSources = Omit<PiecePluginSources, "reusedRules"> & {
  readonly checks: readonly PluginCheck[];
  readonly reusedRulesFor: (check: PluginCheck) => ReusedRulePort;
  readonly editionFor: (check: PluginCheck) => Edition;
  readonly installRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly boundary: EslintMajorBoundary;
};

export type HonePluginFailure =
  | ChecksPluginFailure
  | { readonly kind: "piece-unreadable"; readonly pieceFile: string; readonly detail: string }
  | (PiecePluginFailure & { readonly pieceFile: string });

type Built<Value> = Result<Value, HonePluginFailure>;

type ReadPieceSource = {
  readonly source: PieceSource;
  readonly sourceEditions: readonly Edition[];
};

const pieceSourceOf = async (
  request: HonePluginSources & { readonly check: PluginCheck },
): Promise<Built<ReadPieceSource>> => {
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
  const settings = createEslintPieceSettings({
    settings: piece.value.settings,
    edition: request.editionFor(check),
  });
  if (settings.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "piece-source-invalid", pieceFile, detail: settings.error },
    };
  }
  const plugin = await readPiecePlugin({
    ...request,
    reusedRules: request.reusedRulesFor(check),
    settings: settings.value,
    pieceRoot: piece.value.pieceRoot,
  });
  return plugin.outcome === "failed"
    ? { outcome: "failed", error: { ...plugin.error, pieceFile } }
    : {
        outcome: "ok",
        value: {
          source: { check, pieceFile, ruleName: settings.value.rule, plugin: plugin.value },
          sourceEditions: [...(settings.value.reusesByEdition?.keys() ?? [])],
        },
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

export const mapBindingsToEditionFor = (request: {
  readonly bindings: readonly Pick<CheckBinding, "address" | "ruleSet" | "engine" | "edition">[];
}): HonePluginSources["editionFor"] => {
  const editions = new Map(
    request.bindings
      .filter(
        (binding) =>
          binding.engine === ESLINT_MECHANISM && createRuleSetFacts(binding).checks === "built-in",
      )
      .map((binding) => [binding.address, binding.edition]),
  );
  return (check) => editions.get(mapCheckToAddressText({ check })) ?? FIRST_EDITION;
};

const readPieceSources = async (
  request: HonePluginSources,
): Promise<Built<readonly ReadPieceSource[]>> =>
  gatheredOutcomes({
    outcomes: await Promise.all(
      request.checks.map(async (check) =>
        listedOutcome({ outcome: await pieceSourceOf({ ...request, check }) }),
      ),
    ),
  });

const listEslintChecks = (request: {
  readonly checks: readonly PluginCheck[];
}): readonly PluginCheck[] =>
  request.checks.filter((check) => mapCheckToEslintRun({ check }) === "eslint");

export const honePluginAt = async (request: HonePluginSources): Promise<Built<ChecksPlugin>> => {
  const sources = await readPieceSources({ ...request, checks: listEslintChecks(request) });
  return sources.outcome === "failed"
    ? sources
    : checksPluginOf({
        sources: sources.value.map(({ source }) => source),
        boundary: request.boundary,
      });
};

const createEditionRules = async (
  request: Omit<HonePluginSources, "editionFor"> & {
    readonly edition: Edition;
    readonly sources: readonly ReadPieceSource[];
  },
): Promise<Built<readonly (readonly [Edition, EditionRules])[]>> => {
  const { edition } = request;
  const changed = request.sources.filter(({ sourceEditions }) => sourceEditions.includes(edition));
  const sources = await readPieceSources({
    ...request,
    checks: changed.map(({ source }) => source.check),
    editionFor: () => edition,
  });
  if (sources.outcome === "failed") return sources;
  const plugin = checksPluginOf({
    sources: sources.value.map(({ source }) => source),
    boundary: request.boundary,
  });
  return plugin.outcome === "failed"
    ? plugin
    : { outcome: "ok", value: [[edition, { rules: plugin.value.rules }]] };
};

export const honePluginWithEditionsAt = async (
  request: Omit<HonePluginSources, "editionFor">,
): Promise<Built<EditionedChecksPlugin>> => {
  const sources = await readPieceSources({
    ...request,
    checks: listEslintChecks(request),
    editionFor: () => FIRST_EDITION,
  });
  if (sources.outcome === "failed") return sources;
  const plugin = checksPluginOf({
    sources: sources.value.map(({ source }) => source),
    boundary: request.boundary,
  });
  if (plugin.outcome === "failed") return plugin;
  const editions = [...new Set(sources.value.flatMap(({ sourceEditions }) => sourceEditions))];
  const built = gatheredOutcomes({
    outcomes: await Promise.all(
      editions.map((edition) =>
        createEditionRules({ ...request, edition, sources: sources.value }),
      ),
    ),
  });
  return built.outcome === "failed"
    ? built
    : { outcome: "ok", value: { ...plugin.value, editions: Object.fromEntries(built.value) } };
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
    case "rule-needs-types":
      return `the piece ${failure.pieceFile} cannot be built: ${mapReusedRuleFailureToText({ failure })}`;
    case "piece-rule-missing":
      return `the piece ${failure.pieceFile} runs the rule ${failure.rule}, which its plugin module does not hold`;
    case "check-rule-missing":
      return `the check ${failure.ruleId} runs on ESLint, but no piece of this install holds its rule`;
  }
};

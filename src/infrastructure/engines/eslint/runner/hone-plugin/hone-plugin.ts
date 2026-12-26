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
import type { HonePluginFault } from "../../../../../domain/runner/tool-fault.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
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
import {
  type ChecksPlugin,
  createChecksPlugin,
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

type Built<Value> = Result<Value, HonePluginFault>;

type ReadPieceSource = {
  readonly source: PieceSource;
  readonly sourceEditions: readonly Edition[];
};

const readPieceSource = async (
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
  const settings = createEslintPieceSettings({
    settings: piece.value.settings,
    edition: request.editionFor(check),
  });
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
        listedOutcome({ outcome: await readPieceSource({ ...request, check }) }),
      ),
    ),
  });

const listEslintChecks = (request: {
  readonly checks: readonly PluginCheck[];
}): readonly PluginCheck[] =>
  request.checks.filter((check) => mapCheckToEslintRun({ check }) === "eslint");

export const buildHonePlugin = async (request: HonePluginSources): Promise<Built<ChecksPlugin>> => {
  const sources = await readPieceSources({ ...request, checks: listEslintChecks(request) });
  return sources.outcome === "failed"
    ? sources
    : createChecksPlugin({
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
  const plugin = createChecksPlugin({
    sources: sources.value.map(({ source }) => source),
    boundary: request.boundary,
  });
  return plugin.outcome === "failed"
    ? plugin
    : { outcome: "ok", value: [[edition, { rules: plugin.value.rules }]] };
};

export const buildHonePluginWithEditions = async (
  request: Omit<HonePluginSources, "editionFor">,
): Promise<Built<EditionedChecksPlugin>> => {
  const sources = await readPieceSources({
    ...request,
    checks: listEslintChecks(request),
    editionFor: () => FIRST_EDITION,
  });
  if (sources.outcome === "failed") return sources;
  const plugin = createChecksPlugin({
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

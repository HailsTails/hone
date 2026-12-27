import type { FileReadFailure } from "../../../domain/content-files/content-file-failure.ts";
import { mapTextToCheckNames } from "../../../domain/language-layer/check-address-text.ts";
import {
  createRuleSetsInEffect,
  type RuleSetCatalogue,
  type RuleSetsInEffect,
} from "../../../domain/language-layer/rule-sets-in-effect.ts";
import type {
  CheckAddress,
  SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseEditions } from "../../../domain/rule-set/edition-types.ts";
import { compareRuleSets, createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
import type { ClauseExceptions } from "../../../domain/rule-set/rule-set-types.ts";
import type { RuleSetsFailure } from "../../../domain/rule-set/rule-sets-failure.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import { bindCheck } from "../../../domain/runner/check-binding.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import type {
  OverrideForfeiture,
  ReplacedForfeiture,
} from "../../../domain/settings/assessment.ts";
import {
  type CheckChoiceRefusal,
  type ChosenCheck,
  createNamedCheckChoices,
} from "../../../domain/settings/check-choices.ts";
import { createSettledCheckSettings } from "../../../domain/settings/clause-settings/check-settings.ts";
import { mapConventionReadersToSettingsOutcome } from "../../../domain/settings/convention-readers.ts";
import { mapEditionToConventions } from "../../../domain/settings/conventions.ts";
import type { Conventions } from "../../../domain/settings/conventions.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import { type ListedAddress, listedAddressText } from "../../../domain/settings/listed-address.ts";
import type { VersionTwoReportOutput } from "../../../domain/settings/report-output.ts";
import type { RunSettings } from "../../../domain/settings/run-settings.ts";
import type { SettingsFileFailure } from "../../../domain/settings/settings-file-failure.ts";
import type {
  EslintConfigLookupChoice,
  SettingsFile,
} from "../../../domain/settings/settings-file.ts";
import type { SettingsNote } from "../../../domain/settings/settings-note.ts";
import type {
  CheckPieceSource,
  SettingsDocument,
  SettingsSources,
} from "../../ports/settings-sources.ts";
import type {
  SettingsFileFormat,
  VersionTwoSettingsFile,
} from "../../ports/settings/settings-file-format.ts";

export type SettingsFailure =
  | SettingsFileFailure
  | RuleSetsFailure
  | FileReadFailure
  | EngineFailure
  | CheckChoiceRefusal;

type SourcesRequest = { readonly sources: SettingsSources; readonly file: SettingsFile };

const ruleSetsListed = (request: {
  readonly file: SettingsFile;
}): readonly ClauseAddress["ruleSet"][] => {
  const ruleSets = [
    ...request.file.checks.map((listed) => listed.address),
    ...request.file.checkSettings.map((given) => given.address),
  ].map((address) => address.ruleSet);
  return ruleSets.filter(
    (ruleSet, index) =>
      ruleSets.findIndex(
        (earlier) => compareRuleSets({ left: earlier, right: ruleSet }) === "same",
      ) === index,
  );
};

const readHeldCatalogues = (
  request: SourcesRequest & { readonly catalogue: SymptomCatalogue },
): Result<readonly RuleSetCatalogue[], RuleSetsFailure | FileReadFailure> => {
  const held = everyOk({
    entries: ruleSetsListed(request),
    resolve: (ruleSet): Result<readonly RuleSetCatalogue[], RuleSetsFailure | FileReadFailure> => {
      if (createRuleSetFacts({ ruleSet }).filesRoot === "install-root") {
        return { outcome: "ok", value: [{ ruleSet, catalogue: request.catalogue }] };
      }
      const ruleSetRoot = request.sources.ruleSetRoot({ ruleSet, ruleSets: request.file.ruleSets });
      if (ruleSetRoot.outcome === "failed") {
        return ruleSetRoot;
      }
      const catalogue = request.sources.catalogue({ ruleSetRoot: ruleSetRoot.value, ruleSet });
      if (catalogue.outcome === "failed") {
        return catalogue;
      }
      return {
        outcome: "ok",
        value:
          catalogue.value.held === "catalogue"
            ? [{ ruleSet, catalogue: catalogue.value.catalogue }]
            : [],
      };
    },
  });
  return held.outcome === "failed" ? held : { outcome: "ok", value: held.value.flat() };
};

const readVersionTwoSettingsFile = (
  request: Pick<NamedSettingsRequest, "sources" | "settingsFormat">,
): Result<
  SettingsDocument & { readonly file: VersionTwoSettingsFile },
  SettingsFileFailure | FileReadFailure
> => {
  const document = request.sources.settingsFile();
  if (document.outcome === "failed") {
    return document;
  }
  const file = request.settingsFormat.fileOf({ document: document.value.document });
  if (file.outcome === "ok") {
    return { outcome: "ok", value: { ...document.value, file: file.value } };
  }
  if (file.error.kind === "layers-object-form")
    return {
      outcome: "failed",
      error: { kind: "upgrade-needed", path: document.value.path, outdated: "layers-object-form" },
    };
  return file.error.kind === "malformed"
    ? {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: document.value.path,
          detail: { kind: "settings-file", faults: file.error.faults },
        },
      }
    : { outcome: "failed", error: file.error };
};

type SelectedCheck = {
  readonly address: ListedAddress;
  readonly exceptions: ClauseExceptions;
  readonly binding: CheckBinding;
  readonly editions: ClauseEditions;
  readonly forfeiture?: OverrideForfeiture;
  readonly replaced?: ReplacedForfeiture;
};

export type NamedSettingsReading = {
  readonly runSettings: RunSettings<VersionTwoReportOutput>;
  readonly eslintConfigLookup: EslintConfigLookupChoice;
  readonly eslintProjectionKind: VersionTwoSettingsFile["eslintProjectionKind"];
  readonly target: VersionTwoSettingsFile["target"];
  readonly conventions: Conventions;
  readonly notes: readonly SettingsNote[];
  readonly available: readonly CheckAddress[];
  readonly content: RuleSetsInEffect;
  readonly selection: {
    readonly selected: readonly SelectedCheck[];
    readonly notRun: readonly ChosenCheck[];
    readonly notAdopted: readonly ChosenCheck[];
    readonly excluded: VersionTwoSettingsFile["exclude"];
    readonly eslintConfigRoots: VersionTwoSettingsFile["eslintConfigRoots"];
  };
};

type NamedSettingsRequest = {
  readonly catalogue: SymptomCatalogue;
  readonly sources: SettingsSources;
  readonly readPiece: CheckPieceSource;
  readonly settingsFormat: Pick<SettingsFileFormat, "fileOf">;
};

const createSelectedCheck = (
  request: SourcesRequest & {
    readonly chosen: ChosenCheck;
    readonly readPiece: CheckPieceSource;
    readonly settingsPath: string;
  },
): Result<readonly SelectedCheck[], SettingsFailure> => {
  const { chosen } = request;
  if (chosen.choice.state !== "run") {
    return { outcome: "ok", value: [] };
  }
  const { engine, settings, forfeiture } = chosen.choice;
  const names = mapTextToCheckNames({ text: chosen.address.check });
  if (names === undefined) {
    return {
      outcome: "failed",
      error: { kind: "unknown-check", address: listedAddressText({ address: chosen.address }) },
    };
  }
  const ruleSetRoot = request.sources.ruleSetRoot({
    ruleSet: chosen.address.ruleSet,
    ruleSets: request.file.ruleSets,
  });
  if (ruleSetRoot.outcome === "failed") return ruleSetRoot;
  const piece = request.readPiece({ names, ruleSetRoot: ruleSetRoot.value, engine });
  if (piece.outcome === "failed") return piece;
  const settled = createSettledCheckSettings({
    given: settings,
    declarations: piece.value.declarations,
    editions: piece.value.editions,
    checkEditions: request.file.checkEditions,
  });
  if (settled.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-malformed", path: request.settingsPath, detail: settled.error },
    };
  }
  return {
    outcome: "ok",
    value: [
      {
        address: chosen.address,
        exceptions: piece.value.exceptions,
        editions: piece.value.editions,
        ...(forfeiture === undefined ? {} : { forfeiture }),
        binding: bindCheck({
          address: chosen.address.check,
          ruleSet: chosen.address.ruleSet,
          engine: engine,
          anchor: piece.value.anchor,
          pieceRoot: piece.value.pieceRoot,
          settings: piece.value.settings,
          forms: piece.value.forms,
          conventions: mapEditionToConventions({
            conventions: piece.value.conventions,
            edition: settled.value.edition,
          }),
          scope: piece.value.scope,
          casing: request.file.conventions.conventions.casing,
          ...(piece.value.typeNeed === undefined ? {} : { typeNeed: piece.value.typeNeed }),
          findingSpecificsFrom: piece.value.findingSpecificsFrom,
          settingValues: settled.value.checkSettings,
          edition: settled.value.edition,
        }),
      },
    ],
  };
};

const bindNamedSettings = (
  request: SourcesRequest & {
    readonly catalogue: SymptomCatalogue;
    readonly readPiece: CheckPieceSource;
    readonly path: string;
  },
): Result<Omit<NamedSettingsReading, "eslintProjectionKind" | "target">, SettingsFailure> => {
  const { file, path } = request;
  const held = readHeldCatalogues({ sources: request.sources, file, catalogue: request.catalogue });
  if (held.outcome === "failed") return held;
  const ruleSets = createRuleSetsInEffect({ tool: request.catalogue, listed: held.value });
  if (ruleSets.outcome === "failed") return ruleSets;
  const choices = createNamedCheckChoices({
    content: ruleSets.value,
    checks: file.checks,
    checkSettings: file.checkSettings,
    forfeitureOverrides: file.forfeitureOverrides,
  });
  if (choices.outcome === "failed") return choices;
  const selected = everyOk({
    entries: choices.value.checks,
    resolve: (chosen) => createSelectedCheck({ ...request, file, chosen, settingsPath: path }),
  });
  if (selected.outcome === "failed") return selected;
  const notes = mapConventionReadersToSettingsOutcome({
    reading: file.conventions,
    readers: selected.value.flat().map(({ binding }) => ({
      address: binding.address,
      conventions: binding.conventions ?? [],
    })),
  });
  if (notes.outcome === "failed") return notes;
  return {
    outcome: "ok",
    value: {
      selection: {
        selected: selected.value.flat(),
        notRun: choices.value.checks.filter(({ choice }) => choice.state === "not-run"),
        notAdopted: choices.value.checks.filter(({ choice }) => choice.state === "not-adopted"),
        excluded: file.exclude,
        eslintConfigRoots: file.eslintConfigRoots,
      },
      runSettings: { reportOutput: file.reportOutput, assessment: { forfeiture: file.forfeiture } },
      eslintConfigLookup: file.eslintConfigLookup,
      conventions: file.conventions.conventions,
      notes: notes.value,
      available: choices.value.available,
      content: ruleSets.value,
    },
  };
};

export const readNamedSettingsFile = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly sources: SettingsSources;
  readonly file: VersionTwoSettingsFile;
  readonly readPiece: CheckPieceSource;
  readonly path: string;
}): Result<NamedSettingsReading, SettingsFailure> => {
  const bound = bindNamedSettings(request);
  return bound.outcome === "failed"
    ? bound
    : {
        outcome: "ok",
        value: {
          ...bound.value,
          eslintProjectionKind: request.file.eslintProjectionKind,
          target: request.file.target,
        },
      };
};

export const readNamedSettings = (
  request: NamedSettingsRequest,
): Result<NamedSettingsReading, SettingsFailure> => {
  const parsed = readVersionTwoSettingsFile(request);
  return parsed.outcome === "failed"
    ? parsed
    : readNamedSettingsFile({ ...request, file: parsed.value.file, path: parsed.value.path });
};

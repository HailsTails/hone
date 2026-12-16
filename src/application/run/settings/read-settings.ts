import {
  checkAddressTextOf,
  checkNamesOf,
} from "../../../domain/language-layer/check-address-text.ts";
import { createClauseChecks } from "../../../domain/language-layer/clause-checks.ts";
import { createCheckEngines } from "../../../domain/language-layer/rule-content.ts";
import type { Check, SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { UpgradeNeeded } from "../../../domain/report/run-load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import type { ClauseEditions } from "../../../domain/rule-set/edition-types.ts";
import type { ClauseExceptions } from "../../../domain/rule-set/rule-set-types.ts";
import { bindCheck } from "../../../domain/runner/check-binding.ts";
import type { CheckBinding } from "../../../domain/runner/check-binding.ts";
import type {
  OverrideForfeiture,
  ReplacedForfeiture,
} from "../../../domain/settings/assessment.ts";
import {
  type CheckChoiceRefusal,
  type ChosenCheck,
  namedCheckChoicesOf,
  type RuleSetCatalogue,
  sameRuleSet,
} from "../../../domain/settings/check-choices.ts";
import { settledCheckSettings } from "../../../domain/settings/clause-settings/check-settings.ts";
import { mapConventionReadersToSettingsOutcome } from "../../../domain/settings/convention-readers.ts";
import type { Conventions } from "../../../domain/settings/conventions.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type { ListedAddress } from "../../../domain/settings/listed-address.ts";
import type { VersionTwoReportOutput } from "../../../domain/settings/report-output.ts";
import type { RunSettings } from "../../../domain/settings/run-settings.ts";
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

export type SettingsFailure = VersionTwoLoadFailure | CheckChoiceRefusal | UpgradeNeeded;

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
      ruleSets.findIndex((earlier) => sameRuleSet({ left: earlier, right: ruleSet }) === "same") ===
      index,
  );
};

const cataloguesHeld = (
  request: SourcesRequest,
): Result<readonly RuleSetCatalogue[], VersionTwoLoadFailure> => {
  const held = everyOk({
    entries: ruleSetsListed(request),
    resolve: (ruleSet): Result<readonly RuleSetCatalogue[], VersionTwoLoadFailure> => {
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

const parsedSettingsFile = (
  request: Pick<NamedSettingsRequest, "sources" | "settingsFormat">,
): Result<
  SettingsDocument & { readonly file: VersionTwoSettingsFile },
  VersionTwoLoadFailure | UpgradeNeeded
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
        error: { kind: "file-malformed", path: document.value.path, detail: file.error.detail },
      }
    : { outcome: "failed", error: file.error };
};

type SelectedCheck = {
  readonly address: ListedAddress;
  readonly check: Check;
  readonly exceptions: ClauseExceptions;
  readonly binding: CheckBinding;
  readonly editions: ClauseEditions;
  readonly forfeiture?: OverrideForfeiture;
  readonly replaced?: ReplacedForfeiture;
};

export type NamedSettingsReading = {
  readonly externalCatalogues?: readonly RuleSetCatalogue[];
  readonly runSettings: RunSettings<VersionTwoReportOutput>;
  readonly eslintConfigLookup: EslintConfigLookupChoice;
  readonly eslintProjectionKind: VersionTwoSettingsFile["eslintProjectionKind"];
  readonly target: VersionTwoSettingsFile["target"];
  readonly conventions: Conventions;
  readonly notes: readonly SettingsNote[];
  readonly available: readonly Check[];
  readonly selection: {
    readonly selected: readonly SelectedCheck[];
    readonly notRun: readonly ChosenCheck[];
    readonly notAdopted: readonly ChosenCheck[];
    readonly excluded: VersionTwoSettingsFile["exclude"];
    readonly eslintConfigRoots: VersionTwoSettingsFile["eslintConfigRoots"];
  };
};

export const listRuleSetCatalogues = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly settings: Pick<NamedSettingsReading, "externalCatalogues">;
}): readonly RuleSetCatalogue[] => [
  { ruleSet: TOOL_RULE_SET, catalogue: request.catalogue },
  ...(request.settings.externalCatalogues ?? []),
];

export const mapSettingsToCatalogue = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly settings: NamedSettingsReading;
}): SymptomCatalogue => {
  const external = request.settings.externalCatalogues ?? [];
  return external.length === 0
    ? request.catalogue
    : {
        ...request.catalogue,
        checks: [
          ...request.catalogue.checks,
          ...external.flatMap(({ catalogue }) => catalogue.checks),
        ],
        principles: [
          ...request.catalogue.principles,
          ...external.flatMap(({ catalogue }) => catalogue.principles),
        ],
        rules: [
          ...request.catalogue.rules,
          ...external.flatMap(({ catalogue }) => catalogue.rules),
        ],
        cases: [
          ...request.catalogue.cases,
          ...external.flatMap(({ catalogue }) => catalogue.cases),
        ],
        symptoms: [
          ...request.catalogue.symptoms,
          ...external.flatMap(({ catalogue }) => catalogue.symptoms),
        ],
        recipes: [
          ...request.catalogue.recipes,
          ...external.flatMap(({ catalogue }) => catalogue.recipes),
        ],
      };
};

type NamedSettingsRequest = {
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
  const { mechanism, settings, forfeiture } = chosen.choice;
  const names = checkNamesOf({ text: chosen.address.check });
  if (names === undefined) {
    return {
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: request.settingsPath,
        detail: `invalid check address ${chosen.address.check}`,
      },
    };
  }
  const ruleSetRoot = request.sources.ruleSetRoot({
    ruleSet: chosen.address.ruleSet,
    ruleSets: request.file.ruleSets,
  });
  if (ruleSetRoot.outcome === "failed") return ruleSetRoot;
  const piece = request.readPiece({ names, ruleSetRoot: ruleSetRoot.value, mechanism });
  if (piece.outcome === "failed") return piece;
  const settled = settledCheckSettings({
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
        check: chosen.check,
        exceptions: piece.value.exceptions,
        editions: piece.value.editions,
        ...(forfeiture === undefined ? {} : { forfeiture }),
        binding: bindCheck({
          address: chosen.address.check,
          ruleSet: chosen.address.ruleSet,
          engine: mechanism,
          anchor: piece.value.anchor,
          pieceRoot: piece.value.pieceRoot,
          settings: piece.value.settings,
          forms: piece.value.forms,
          conventions: piece.value.conventions,
          scope: piece.value.scope,
          findingSpecificsFrom: piece.value.findingSpecificsFrom,
          checkSettings: settled.value.clauseSettings,
          edition: settled.value.edition,
        }),
      },
    ],
  };
};

const checkSharedAcrossRuleSetsOf = (request: {
  readonly catalogues: readonly RuleSetCatalogue[];
}): VersionTwoLoadFailure | undefined => {
  const held = request.catalogues.flatMap(({ ruleSet, catalogue }) =>
    catalogue.checks.map((check) => ({
      address: checkAddressTextOf({ check }),
      owner: ruleSet === TOOL_RULE_SET ? TOOL_RULE_SET : ruleSet.name,
    })),
  );
  const [shared] = held.flatMap((each) =>
    held
      .filter((other) => other.address === each.address && other.owner !== each.owner)
      .map((other): VersionTwoLoadFailure => ({
        kind: "rule-sets-share-a-check",
        check: each.address,
        ruleSets: [each.owner, other.owner],
      })),
  );
  return shared;
};

const bindNamedSettings = (
  request: SourcesRequest & {
    readonly readPiece: CheckPieceSource;
    readonly path: string;
  },
): Result<Omit<NamedSettingsReading, "eslintProjectionKind" | "target">, SettingsFailure> => {
  const { file, path } = request;
  const catalogues = cataloguesHeld({ sources: request.sources, file });
  if (catalogues.outcome === "failed") return catalogues;
  const shared = checkSharedAcrossRuleSetsOf({ catalogues: catalogues.value });
  if (shared !== undefined) {
    return { outcome: "failed", error: shared };
  }
  const contents = catalogues.value.map(({ catalogue }) => catalogue);
  const choices = namedCheckChoicesOf({
    catalogues: catalogues.value,
    engines: createCheckEngines({ catalogues: contents }),
    clauseChecks: createClauseChecks({ catalogues: contents }),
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
    declared: file.conventions.declared,
    readers: selected.value.flat().map(({ binding }) => ({
      address: binding.address,
      conventions: binding.conventions ?? [],
    })),
  });
  if (notes.outcome === "failed") return notes;
  const externalCatalogues = catalogues.value.filter(({ ruleSet }) => ruleSet !== TOOL_RULE_SET);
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
      ...(externalCatalogues.length === 0 ? {} : { externalCatalogues }),
    },
  };
};

export const readNamedSettingsFile = (request: {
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
  const parsed = parsedSettingsFile(request);
  return parsed.outcome === "failed"
    ? parsed
    : readNamedSettingsFile({ ...request, file: parsed.value.file, path: parsed.value.path });
};

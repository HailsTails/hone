import {
  mapCheckToAddressText,
  mapTextToCheckNames,
} from "../../../domain/language-layer/check-address-text.ts";
import { createRuleContent } from "../../../domain/language-layer/rule-content.ts";
import type { Check, SymptomCatalogue } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { UpgradeNeeded } from "../../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../../../domain/rule-set/clause-address.ts";
import type { ClauseEditions } from "../../../domain/rule-set/edition-types.ts";
import { compareRuleSets, createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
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
  createNamedCheckChoices,
  type NamedCheckChoices,
  type RuleSetCatalogue,
} from "../../../domain/settings/check-choices.ts";
import {
  type SettledCheckSettings,
  settledCheckSettings,
} from "../../../domain/settings/clause-settings/check-settings.ts";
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
import {
  createVocabulary,
  mapRuleSetsToVocabularyChain,
  type Term,
  type Vocabulary,
} from "../../../domain/vocabulary/vocabulary.ts";
import type {
  CheckPiece,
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
      ruleSets.findIndex(
        (earlier) => compareRuleSets({ left: earlier, right: ruleSet }) === "same",
      ) === index,
  );
};

const readAtRuleSetRoot = <Value>(
  request: SourcesRequest & {
    readonly ruleSet: ClauseAddress["ruleSet"];
    readonly read: (ruleSetRoot: AbsolutePath) => Result<Value, VersionTwoLoadFailure>;
  },
): Result<Value, VersionTwoLoadFailure> => {
  const { ruleSet, file } = request;
  const ruleSetRoot = request.sources.ruleSetRoot({ ruleSet, ruleSets: file.ruleSets });
  return ruleSetRoot.outcome === "failed" ? ruleSetRoot : request.read(ruleSetRoot.value);
};

const readHeldCatalogues = (
  request: SourcesRequest & { readonly catalogue: SymptomCatalogue },
): Result<readonly RuleSetCatalogue[], VersionTwoLoadFailure> => {
  const held = everyOk({
    entries: ruleSetsListed(request),
    resolve: (ruleSet): Result<readonly RuleSetCatalogue[], VersionTwoLoadFailure> =>
      createRuleSetFacts({ ruleSet }).filesRoot === "install-root"
        ? { outcome: "ok", value: [{ ruleSet, catalogue: request.catalogue }] }
        : readAtRuleSetRoot({
            ...request,
            ruleSet,
            read: (ruleSetRoot): Result<readonly RuleSetCatalogue[], VersionTwoLoadFailure> => {
              const catalogue = request.sources.catalogue({ ruleSetRoot, ruleSet });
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
          }),
  });
  return held.outcome === "failed" ? held : { outcome: "ok", value: held.value.flat() };
};

const readVocabulary = (request: SourcesRequest): Result<Vocabulary, VersionTwoLoadFailure> => {
  const chain = everyOk({
    entries: mapRuleSetsToVocabularyChain({ ruleSets: ruleSetsListed(request) }),
    resolve: (ruleSet) =>
      readAtRuleSetRoot({
        ...request,
        ruleSet,
        read: (ruleSetRoot): Result<readonly Term[], VersionTwoLoadFailure> =>
          request.sources.terms({ ruleSetRoot }),
      }),
  });
  return chain.outcome === "failed"
    ? chain
    : { outcome: "ok", value: createVocabulary({ chain: chain.value }) };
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
  readonly runSettings: RunSettings<VersionTwoReportOutput>;
  readonly eslintConfigLookup: EslintConfigLookupChoice;
  readonly eslintProjectionKind: VersionTwoSettingsFile["eslintProjectionKind"];
  readonly target: VersionTwoSettingsFile["target"];
  readonly conventions: Conventions;
  readonly notes: readonly SettingsNote[];
  readonly available: readonly Check[];
  readonly content: NamedCheckChoices["content"];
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

type PieceRead = {
  readonly chosen: ChosenCheck;
  readonly choice: Extract<ChosenCheck["choice"], { readonly state: "run" }>;
  readonly piece: CheckPiece;
  readonly settled: SettledCheckSettings;
};

const readSelectedPiece = (
  request: SourcesRequest & {
    readonly chosen: ChosenCheck;
    readonly readPiece: CheckPieceSource;
    readonly settingsPath: string;
  },
): Result<readonly PieceRead[], SettingsFailure> => {
  const { chosen } = request;
  const { choice } = chosen;
  if (choice.state !== "run") {
    return { outcome: "ok", value: [] };
  }
  const names = mapTextToCheckNames({ text: chosen.address.check });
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
  const piece = request.readPiece({
    names,
    ruleSetRoot: ruleSetRoot.value,
    mechanism: choice.mechanism,
  });
  if (piece.outcome === "failed") return piece;
  const settled = settledCheckSettings({
    given: choice.settings,
    declarations: piece.value.declarations,
    editions: piece.value.editions,
    checkEditions: request.file.checkEditions,
  });
  return settled.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-malformed", path: request.settingsPath, detail: settled.error },
      }
    : { outcome: "ok", value: [{ chosen, choice, piece: piece.value, settled: settled.value }] };
};

const readVocabularyWhenRead = (
  request: SourcesRequest & { readonly pieces: readonly PieceRead[] },
): Result<Vocabulary, VersionTwoLoadFailure> =>
  request.pieces.some(({ piece }) => piece.vocabulary.length > 0)
    ? readVocabulary(request)
    : { outcome: "ok", value: createVocabulary({ chain: [] }) };

const createSelectedCheck = (
  request: PieceRead & { readonly vocabulary: Vocabulary },
): SelectedCheck => {
  const { chosen, choice, piece, settled } = request;
  return {
    address: chosen.address,
    check: chosen.check,
    exceptions: piece.exceptions,
    editions: piece.editions,
    ...(choice.forfeiture === undefined ? {} : { forfeiture: choice.forfeiture }),
    binding: bindCheck({
      address: chosen.address.check,
      ruleSet: chosen.address.ruleSet,
      engine: choice.mechanism,
      anchor: piece.anchor,
      pieceRoot: piece.pieceRoot,
      settings: piece.settings,
      forms: piece.forms,
      conventions: piece.conventions,
      vocabularyRead: { vocabulary: request.vocabulary, parts: piece.vocabulary },
      scope: piece.scope,
      findingSpecificsFrom: piece.findingSpecificsFrom,
      checkSettings: settled.clauseSettings,
      edition: settled.edition,
    }),
  };
};

const checkSharedAcrossRuleSetsOf = (request: {
  readonly catalogues: readonly RuleSetCatalogue[];
}): VersionTwoLoadFailure | undefined => {
  const held = request.catalogues.flatMap(({ ruleSet, catalogue }) =>
    catalogue.checks.map((check) => ({
      address: mapCheckToAddressText({ check }),
      owner: createRuleSetFacts({ ruleSet }).owner,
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

const readSelectedChecks = (
  request: SourcesRequest & {
    readonly chosen: readonly ChosenCheck[];
    readonly readPiece: CheckPieceSource;
    readonly settingsPath: string;
  },
): Result<readonly SelectedCheck[], SettingsFailure> => {
  const pieces = everyOk({
    entries: request.chosen,
    resolve: (chosen) => readSelectedPiece({ ...request, chosen }),
  });
  if (pieces.outcome === "failed") return pieces;
  const vocabulary = readVocabularyWhenRead({ ...request, pieces: pieces.value.flat() });
  if (vocabulary.outcome === "failed") return vocabulary;
  return {
    outcome: "ok",
    value: pieces.value
      .flat()
      .map((read) => createSelectedCheck({ ...read, vocabulary: vocabulary.value })),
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
  const externalCatalogues = held.value.filter(
    ({ ruleSet }) => createRuleSetFacts({ ruleSet }).read === "with-its-checks",
  );
  const catalogues = held.value;
  const shared = checkSharedAcrossRuleSetsOf({ catalogues });
  if (shared !== undefined) {
    return { outcome: "failed", error: shared };
  }
  const choices = createNamedCheckChoices({
    catalogues,
    content: createRuleContent({
      catalogues: [{ ruleSet: TOOL_RULE_SET, catalogue: request.catalogue }, ...externalCatalogues],
    }),
    checks: file.checks,
    checkSettings: file.checkSettings,
    forfeitureOverrides: file.forfeitureOverrides,
  });
  if (choices.outcome === "failed") return choices;
  const read = readSelectedChecks({ ...request, chosen: choices.value.checks, settingsPath: path });
  if (read.outcome === "failed") return read;
  const selected = read.value;
  const notes = mapConventionReadersToSettingsOutcome({
    declared: file.conventions.declared,
    readers: selected.map(({ binding }) => ({
      address: binding.address,
      conventions: binding.conventions ?? [],
    })),
  });
  if (notes.outcome === "failed") return notes;
  return {
    outcome: "ok",
    value: {
      selection: {
        selected,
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
      content: choices.value.content,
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
  const parsed = parsedSettingsFile(request);
  return parsed.outcome === "failed"
    ? parsed
    : readNamedSettingsFile({ ...request, file: parsed.value.file, path: parsed.value.path });
};

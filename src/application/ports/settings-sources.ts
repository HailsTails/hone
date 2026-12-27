import type { FileReadFailure } from "../../domain/content-files/content-file-failure.ts";
import type { AnchorKind } from "../../domain/finding/anchor.ts";
import type { CatalogueReadFailure } from "../../domain/language-layer/catalogue-failure.ts";
import type {
  CheckAddressText,
  CheckNames,
} from "../../domain/language-layer/check-address-text.ts";
import type { SpecificEditions } from "../../domain/language-layer/specifics.ts";
import type { CatalogueHolding } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordKind } from "../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { CheckScope } from "../../domain/rule-set/authored-rule-set-types.ts";
import type { DeclaredEditions } from "../../domain/rule-set/edition-types.ts";
import type { EngineId } from "../../domain/rule-set/identifier-types.ts";
import type { RuleSetIdentity } from "../../domain/rule-set/rule-set-identity-types.ts";
import type { CheckExceptions } from "../../domain/rule-set/rule-set-types.ts";
import type { RuleSetsFailure } from "../../domain/rule-set/rule-sets-failure.ts";
import type { EngineFailure } from "../../domain/runner/engine-failure.ts";
import type { TypeNeed } from "../../domain/runner/type-need.ts";
import type { TypedSettingDeclarations } from "../../domain/settings/check-settings/typed-setting-declarations.ts";
import type { ConventionReading } from "../../domain/settings/conventions.ts";
import type { SettingsFileFailure } from "../../domain/settings/settings-file-failure.ts";
import type { DeclaredRuleSet } from "../../domain/settings/settings-file.ts";
import type { DirectoryPort } from "./file-system/directory-port.ts";
import type { FileTextPort } from "./file-system/file-text-port.ts";
import type { ModuleExtension } from "./host/module-extension.ts";
import type { PathPort } from "./host/path-port.ts";

export type SettingsDocument = { readonly path: string; readonly document: unknown };

export type SettingsFileText = SettingsDocument & { readonly text: string };

export type DeclaredPiece = {
  readonly exceptions: CheckExceptions;
  readonly anchor: AnchorKind;
  readonly pieceRoot: string;
  readonly settings: unknown;
  readonly declarations: TypedSettingDeclarations;
  readonly editions: DeclaredEditions;
};

export type CheckPiece = DeclaredPiece & {
  readonly forms: Readonly<Record<string, CheckAddressText>>;
  readonly conventions: readonly ConventionReading[];
  readonly scope?: CheckScope | undefined;
  readonly typeNeed?: TypeNeed;
  readonly findingSpecificsFrom?: SpecificEditions | undefined;
};

export type CheckPieceSource = (request: {
  readonly ruleSetRoot: AbsolutePath;
  readonly names: CheckNames;
  readonly engine: EngineId;
}) => Result<CheckPiece, FileReadFailure | EngineFailure>;

export type SettingsSources = {
  readonly settingsFile: () => Result<SettingsDocument, SettingsFileFailure | FileReadFailure>;
  readonly ruleSetRoot: (request: {
    readonly ruleSet: RuleSetIdentity;
    readonly ruleSets: readonly DeclaredRuleSet[];
  }) => Result<AbsolutePath, RuleSetsFailure>;
  readonly catalogue: (request: {
    readonly ruleSetRoot: AbsolutePath;
    readonly ruleSet: RuleSetIdentity;
  }) => Result<CatalogueHolding, CatalogueReadFailure>;
};

export type SettingsSourceContext = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
  readonly toolRecordKinds: readonly RecordKind[];
};

export type SettingsSourcesOf = (request: SettingsSourceContext) => SettingsSources;

export type CheckPieceSourceOf = (
  request: Pick<SettingsSourceContext, "fileText" | "path" | "installRoot" | "moduleExtension">,
) => CheckPieceSource;

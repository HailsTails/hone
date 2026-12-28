import * as editionReach from "./domain/rule-set/edition-reach.ts";
import * as ruleSetIdentifiers from "./domain/rule-set/identifiers.ts";
import * as testFiles from "./domain/settings/test-files.ts";
import type { TestFiles } from "./domain/settings/test-files.ts";
import * as checkSetting from "./infrastructure/engines/walker/runner/pieces/check-setting.ts";
import * as confinement from "./infrastructure/engines/walker/runner/pieces/confinement.ts";
import * as sourceScope from "./infrastructure/engines/walker/runner/pieces/source-scope.ts";

export type { CheckBinding } from "./domain/runner/check-binding.ts";
export type {
  CheckSettingValue,
  CheckSettingValues,
} from "./domain/settings/check-settings/check-setting-values.ts";
export type {
  LocatedPattern,
  SettingValueOfKind,
} from "./domain/settings/check-settings/check-setting-values.ts";
export type { CheckAddressText } from "./domain/language-layer/check-address-text.ts";
export type { ReportedSpecifics, Specific } from "./domain/language-layer/specifics.ts";
export type { PieceFailure } from "./domain/runner/piece-failure-types.ts";
export type { ReadonlyJsonValue } from "./domain/json-values/json-value.ts";
export type { Edition, EditionReach } from "./domain/rule-set/edition-types.ts";
export type { Remedy } from "./domain/runner/runner-result-types.ts";
export type { Anchor, AnchorKind } from "./domain/finding/anchor.ts";
export type { RuleSetIdentity } from "./domain/rule-set/rule-set-identity-types.ts";
export type { RuleSetName } from "./domain/rule-set/identifier-types.ts";
export type { RepoPath } from "./domain/repository/repo-path-types.ts";
export type { TestFiles } from "./domain/settings/test-files.ts";
export type { Result } from "./domain/result.ts";
export type {
  CommentRange,
  Program,
  SyntaxApi,
  SyntaxNode,
  SyntaxTree,
} from "./infrastructure/engines/walker/runner/toolchain/typescript-parse.ts";
export type { CodeLine } from "./infrastructure/engines/walker/runner/pieces/code-text.ts";
export type {
  FileFacts,
  PerFileWalkerPiece,
  PieceHit,
  PreparedFileCheck,
  PreparedOwnFileCheck,
  PreparedPerFileCheck,
  PreparedWalkerCheck,
  SourceObservers,
  TypedFile,
  WalkerDisk,
  WalkerFile,
  WalkerPiece,
  WalkerRepository,
  WholeRunWalkerPiece,
} from "./infrastructure/engines/walker/runner/pieces/walker-piece.ts";

export const mapFileToFolderScope = sourceScope.mapFileToFolderScope;

export const createConfinedGlobalCallCheck = confinement.createConfinedGlobalCallCheck;

export const readCheckSetting = checkSetting.readCheckSetting;

export const mapEditionToReach = editionReach.mapEditionToReach;

export const isEdition = editionReach.isEdition;

export const isRuleSetName = ruleSetIdentifiers.isRuleSetName;

export const DEFAULT_TEST_FILES: TestFiles = testFiles.DEFAULT_TEST_FILES;

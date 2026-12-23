import type { AnchorKind } from "../finding/anchor.ts";
import type { Specific } from "../language-layer/specifics.ts";
import type { ConventionKey, DeclaredLayer, GeneratedFiles } from "../settings/conventions.ts";
import type { ReadonlyJsonValue } from "../settings/json-values/json-value.ts";

type ClauseExceptionChoices = readonly ["allowed", "refused"];

export type ClauseExceptions = ClauseExceptionChoices[number];

export const CLAUSE_EXCEPTIONS: ClauseExceptionChoices = ["allowed", "refused"];

type AuthoredAlongsideFile = {
  readonly fileName: string;
  readonly source: string;
};

export type AuthoredExample = {
  readonly name: string;
  readonly fileName: string;
  readonly source: string;
  readonly expectedLines: readonly number[];
  readonly edition?: string | undefined;
  readonly layers?: readonly DeclaredLayer[] | undefined;
  readonly generated?: Pick<GeneratedFiles, "outsideParty"> | undefined;
  readonly alongside?: readonly AuthoredAlongsideFile[] | undefined;
  readonly check?: string | undefined;
};

export type AuthoredExamples = {
  readonly flag: readonly AuthoredExample[];
  readonly allow: readonly AuthoredExample[];
};

type ExampleLists = readonly [
  Extract<keyof AuthoredExamples, "flag">,
  Extract<keyof AuthoredExamples, "allow">,
];

export type ExampleList = ExampleLists[number];

export const EXAMPLE_LISTS: ExampleLists = ["flag", "allow"];

type CheckSettingKinds = readonly ["text-list", "pattern-list", "value"];

export type CheckSettingKind = CheckSettingKinds[number];

export const CHECK_SETTING_KINDS: CheckSettingKinds = ["text-list", "pattern-list", "value"];

export type ClauseSettingDeclaration = {
  readonly kind?: CheckSettingKind;
  readonly default: ReadonlyJsonValue;
  readonly choices?: readonly ReadonlyJsonValue[];
};

export type ClauseSettingDeclarations = { readonly [key: string]: ClauseSettingDeclaration };

export type PieceSettings = { readonly [key: string]: ReadonlyJsonValue };

export type ImplementingCheck = { readonly symptom: string; readonly check: string };
type PieceModuleScopes = readonly ["piece", "shared", "runner"];

export type PieceModuleScope = PieceModuleScopes[number];

export const PIECE_MODULE_SCOPES: PieceModuleScopes = ["piece", "shared", "runner"];

type CheckScopes = readonly ["tests", "unit-tests", "production"];

export type CheckScope = CheckScopes[number];

export const CHECK_SCOPES: CheckScopes = ["tests", "unit-tests", "production"];

export type AuthoredPieceDeclaration =
  | {
      readonly version: 2;
      readonly exceptions?: ClauseExceptions;
      readonly checkSettings?: ClauseSettingDeclarations;
      readonly anchor: AnchorKind;
      readonly settings: PieceSettings;
      readonly moduleScope?: PieceModuleScope;
      readonly conventions?: readonly ConventionKey[];
      readonly scope?: CheckScope | undefined;
      readonly forms?: { readonly [form: string]: ImplementingCheck };
      readonly editions?: readonly string[] | undefined;
      readonly findingSpecificsFrom?: { readonly [Reported in Specific]?: string } | undefined;
    }
  | {
      readonly version: 2;
      readonly exceptions?: ClauseExceptions;
      readonly checkSettings?: ClauseSettingDeclarations;
      readonly anchor?: AnchorKind | undefined;
      readonly settings?: PieceSettings;
      readonly implementation: ImplementingCheck;
      readonly editions?: readonly string[] | undefined;
      readonly examples?: "with-implementation" | undefined;
    };

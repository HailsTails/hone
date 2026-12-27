import type { AnchorKind } from "../finding/anchor.ts";
import type { ReadonlyJsonValue } from "../json-values/json-value.ts";
import type { Specific } from "../language-layer/specifics.ts";
import type { ConventionReading, DeclaredLayer, GeneratedFiles } from "../settings/conventions.ts";

type CheckExceptionChoices = readonly ["allowed", "refused"];

export type CheckExceptions = CheckExceptionChoices[number];

export const CHECK_EXCEPTIONS: CheckExceptionChoices = ["allowed", "refused"];

type AuthoredAlongsideFile = {
  readonly fileName: string;
  readonly source: string;
};

type AuthoredVendoredFolder = {
  readonly folder: string;
  readonly outsideParty: string;
  readonly version: string;
  readonly versionAtBase: string;
};

export type AuthoredExample = {
  readonly name: string;
  readonly fileName: string;
  readonly source: string;
  readonly expectedLines: readonly number[];
  readonly edition?: string | undefined;
  readonly layers?: readonly DeclaredLayer[] | undefined;
  readonly generated?: Pick<GeneratedFiles, "outsideParty"> | undefined;
  readonly vendored?: readonly AuthoredVendoredFolder[] | undefined;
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

type CheckSettingKinds = readonly ["text-list", "pattern-list", "located-pattern-list", "value"];

export type CheckSettingKind = CheckSettingKinds[number];

export const CHECK_SETTING_KINDS: CheckSettingKinds = [
  "text-list",
  "pattern-list",
  "located-pattern-list",
  "value",
];

export type CheckSettingDeclaration = {
  readonly kind?: CheckSettingKind;
  readonly default: ReadonlyJsonValue;
  readonly choices?: readonly ReadonlyJsonValue[];
};

export type CheckSettingDeclarations = { readonly [key: string]: CheckSettingDeclaration };

export type PieceSettings = { readonly [key: string]: ReadonlyJsonValue };

export type ImplementingCheck = { readonly symptom: string; readonly check: string };
type PieceModuleScopes = readonly ["piece", "shared", "runner"];

export type PieceModuleScope = PieceModuleScopes[number];

export const PIECE_MODULE_SCOPES: PieceModuleScopes = ["piece", "shared", "runner"];

type CheckScopes = readonly ["production", "tests", "unit-tests"];

export type CheckScope = CheckScopes[number];

export const CHECK_SCOPES: CheckScopes = ["production", "tests", "unit-tests"];

export type AuthoredPieceDeclaration =
  | {
      readonly version: 2;
      readonly exceptions?: CheckExceptions | undefined;
      readonly checkSettings?: CheckSettingDeclarations | undefined;
      readonly anchor: AnchorKind;
      readonly settings: PieceSettings;
      readonly moduleScope?: PieceModuleScope | undefined;
      readonly conventions?: readonly ConventionReading<string>[] | undefined;
      readonly scope?: CheckScope | undefined;
      readonly forms?: { readonly [form: string]: ImplementingCheck } | undefined;
      readonly editions?: readonly string[] | undefined;
      readonly findingSpecificsFrom?: { readonly [Reported in Specific]?: string } | undefined;
    }
  | {
      readonly version: 2;
      readonly exceptions?: CheckExceptions | undefined;
      readonly checkSettings?: CheckSettingDeclarations | undefined;
      readonly anchor?: AnchorKind | undefined;
      readonly settings?: PieceSettings | undefined;
      readonly implementation: ImplementingCheck;
      readonly editions?: readonly string[] | undefined;
      readonly examples?: "with-implementation" | undefined;
    };

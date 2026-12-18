import type { AnchorKind } from "../finding/anchor.ts";
import type { Specific } from "../language-layer/specifics.ts";
import type { ConventionKey, DeclaredLayer } from "../settings/conventions.ts";
import type { ReadonlyJsonValue } from "../settings/json-values/json-value.ts";

export type ClauseExceptions = "allowed" | "refused";

export type AuthoredExample = {
  readonly name: string;
  readonly fileName: string;
  readonly source: string;
  readonly expectedLines: readonly number[];
  readonly edition?: string | undefined;
  readonly layers?: readonly DeclaredLayer[] | undefined;
  readonly check?: string | undefined;
};

export type AuthoredExamples = {
  readonly flag: readonly AuthoredExample[];
  readonly allow: readonly AuthoredExample[];
};

export type ClauseSettingDeclaration = {
  readonly default: ReadonlyJsonValue;
  readonly choices?: readonly ReadonlyJsonValue[];
};

export type ClauseSettingDeclarations = { readonly [key: string]: ClauseSettingDeclaration };

export type PieceSettings = { readonly [key: string]: ReadonlyJsonValue };

export type ImplementingCheck = { readonly symptom: string; readonly check: string };
export type PieceModuleScope = "piece" | "shared" | "runner";
export type CheckScope = "tests" | "unit-tests" | "production";

export type AuthoredPieceDeclaration =
  | {
      readonly version: 2;
      readonly exceptions?: ClauseExceptions | undefined;
      readonly checkSettings?: ClauseSettingDeclarations | undefined;
      readonly anchor: AnchorKind;
      readonly settings: PieceSettings;
      readonly moduleScope?: PieceModuleScope | undefined;
      readonly conventions?: readonly ConventionKey[] | undefined;
      readonly scope?: CheckScope | undefined;
      readonly forms?: { readonly [form: string]: ImplementingCheck } | undefined;
      readonly editions?: readonly string[] | undefined;
      readonly findingSpecificsFrom?: { readonly [Reported in Specific]?: string } | undefined;
    }
  | {
      readonly version: 2;
      readonly exceptions?: ClauseExceptions | undefined;
      readonly checkSettings?: ClauseSettingDeclarations | undefined;
      readonly anchor?: AnchorKind | undefined;
      readonly settings?: PieceSettings | undefined;
      readonly implementation: ImplementingCheck;
      readonly editions?: readonly string[] | undefined;
      readonly examples?: "with-implementation" | undefined;
    };

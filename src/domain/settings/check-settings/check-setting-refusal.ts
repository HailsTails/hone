import type { JsonKind } from "../../json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../../json-values/json-value.ts";
import type { ParserText } from "../../report/parser-text.ts";
import type { CheckSettingKind } from "../../rule-set/authored-rule-set-types.ts";

export type CheckSettingValueRefusal =
  | { readonly kind: "not-a-text-list"; readonly setting: string }
  | {
      readonly kind: "not-a-pattern";
      readonly setting: string;
      readonly entry: string;
      readonly engine: ParserText<"regular-expression">;
    }
  | {
      readonly kind: "not-a-located-pattern-list";
      readonly setting: string;
      readonly given: ReadonlyJsonValue;
    };

export type EditionUndeclared = {
  readonly kind: "edition-undeclared";
  readonly declared: readonly string[];
};

export type GivenSettingRefusal =
  | { readonly kind: "settings-not-taken" }
  | {
      readonly kind: "setting-not-taken";
      readonly setting: string;
      readonly taken: readonly string[];
    }
  | {
      readonly kind: "setting-of-another-kind";
      readonly setting: string;
      readonly expected: JsonKind;
    }
  | {
      readonly kind: "setting-not-a-choice";
      readonly setting: string;
      readonly choices: readonly ReadonlyJsonValue[];
    };

export type DeclaredSettingRefusal = EditionUndeclared | GivenSettingRefusal;

export type CheckSettingRefusal = CheckSettingValueRefusal | DeclaredSettingRefusal;

export type CheckSettingDeclarationRefusal =
  | {
      readonly kind: "kind-disagrees";
      readonly setting: string;
      readonly declared: CheckSettingKind;
      readonly implementation: CheckSettingKind;
    }
  | {
      readonly kind: "choices-on-a-list";
      readonly setting: string;
      readonly settingKind: Exclude<CheckSettingKind, "value">;
    }
  | { readonly kind: "default-refused"; readonly refusal: CheckSettingValueRefusal };

export type CheckSettingRefused = {
  readonly kind: "check-setting-refused";
  readonly check: string;
  readonly refusal: CheckSettingRefusal;
};

export type SettingDeclarationRefused = {
  readonly kind: "setting-declaration-refused";
  readonly check: string;
  readonly refusal: CheckSettingDeclarationRefusal;
};

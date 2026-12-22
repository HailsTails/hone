import type { UnconvertedText } from "../../report/unconverted-text.ts";
import type { CheckSettingKind } from "../../rule-set/authored-rule-set-types.ts";

export type CheckSettingValueRefusal =
  | { readonly kind: "not-a-text-list"; readonly setting: string }
  | {
      readonly kind: "not-a-pattern";
      readonly setting: string;
      readonly entry: string;
      readonly engine: UnconvertedText;
    };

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

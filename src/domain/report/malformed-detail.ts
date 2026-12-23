import type { VersionOneNamesFault } from "../rule-set/version-one-names-fault.ts";
import type {
  CheckSettingDeclarationRefusal,
  CheckSettingValueRefusal,
} from "../settings/clause-settings/check-setting-refusal.ts";
import type { ParserText } from "./parser-text.ts";
import type { UnconvertedText } from "./unconverted-text.ts";

export type CheckSettingRefused = {
  readonly kind: "check-setting-refused";
  readonly check: string;
  readonly refusal: CheckSettingValueRefusal;
};

export type SettingDeclarationRefused = {
  readonly kind: "setting-declaration-refused";
  readonly check: string;
  readonly refusal: CheckSettingDeclarationRefusal;
};

export type MalformedDetail =
  | ParserText<"json">
  | UnconvertedText
  | CheckSettingRefused
  | SettingDeclarationRefused
  | { readonly kind: "version-one-names"; readonly faults: readonly VersionOneNamesFault[] };

import type { CatalogueFault } from "../language-layer/catalogue-fault.ts";
import type { ItemFault } from "../language-layer/item-fault.ts";
import type { VersionTwoNamesFault } from "../language-layer/version-two-names-fault.ts";
import type { ExceptionsFileFault } from "../records/discipline-exceptions/exceptions-file-fault.ts";
import type { VersionOneNamesFault } from "../rule-set/version-one-names-fault.ts";
import type {
  CheckSettingDeclarationRefusal,
  CheckSettingValueRefusal,
} from "../settings/clause-settings/check-setting-refusal.ts";
import type { VersionOneSettingsFault } from "../settings/selection/version-one-settings-fault.ts";
import type { SettingsFault } from "../settings/settings-fault.ts";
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

export type ItemDetail = { readonly kind: "item"; readonly fault: ItemFault };

export type MalformedDetail =
  | ParserText<"json">
  | UnconvertedText
  | CheckSettingRefused
  | SettingDeclarationRefused
  | ItemDetail
  | { readonly kind: "catalogue"; readonly faults: readonly CatalogueFault[] }
  | { readonly kind: "version-two-names"; readonly faults: readonly VersionTwoNamesFault[] }
  | { readonly kind: "settings-file"; readonly faults: readonly SettingsFault[] }
  | {
      readonly kind: "version-one-settings";
      readonly faults: readonly VersionOneSettingsFault[];
    }
  | { readonly kind: "exceptions-file"; readonly faults: readonly ExceptionsFileFault[] }
  | { readonly kind: "version-one-names"; readonly faults: readonly VersionOneNamesFault[] };

import type { CatalogueFault } from "../language-layer/catalogue-fault.ts";
import type { ItemFault } from "../language-layer/item-fault.ts";
import type { VersionTwoNamesFault } from "../language-layer/version-two-names-fault.ts";
import type { ExceptionsFileFault } from "../records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import type { CheckExamplesFault } from "../rule-set/check-examples-fault.ts";
import type { ChecksUnrun } from "../rule-set/engine-bindings.ts";
import type { PieceDeclarationFault } from "../rule-set/piece-declaration-fault.ts";
import type { VersionOneNamesFault } from "../rule-set/upgrade/version-one-names-fault.ts";
import type {
  CheckSettingRefused,
  SettingDeclarationRefused,
} from "../settings/clause-settings/check-setting-refusal.ts";
import type { SettingsFault } from "../settings/settings-fault.ts";
import type { VersionOneSettingsFault } from "../settings/upgrade/selection/version-one-settings-fault.ts";
import type { FieldRefused } from "./field-refused.ts";
import type { ParserText } from "./parser-text.ts";
import type { UnconvertedText } from "./unconverted-text.ts";

export type ItemDetail = { readonly kind: "item"; readonly fault: ItemFault };

export type FormCheckUnregistered = {
  readonly kind: "form-check-unregistered";
  readonly form: string;
  readonly check: string;
};

export type ExamplesSharedWithoutForm = {
  readonly kind: "examples-shared-without-form";
  readonly check: string;
  readonly owner: string;
};

export type MalformedDetail =
  | ParserText<"json">
  | UnconvertedText
  | CheckSettingRefused
  | SettingDeclarationRefused
  | ItemDetail
  | ChecksUnrun
  | FormCheckUnregistered
  | ExamplesSharedWithoutForm
  | PieceDeclarationFault
  | { readonly kind: "check-examples"; readonly faults: readonly CheckExamplesFault[] }
  | { readonly kind: "catalogue"; readonly faults: readonly CatalogueFault[] }
  | { readonly kind: "version-two-names"; readonly faults: readonly VersionTwoNamesFault[] }
  | { readonly kind: "settings-file"; readonly faults: readonly SettingsFault[] }
  | {
      readonly kind: "version-one-settings";
      readonly faults: readonly VersionOneSettingsFault[];
    }
  | { readonly kind: "exceptions-file"; readonly faults: readonly ExceptionsFileFault[] }
  | { readonly kind: "version-one-names"; readonly faults: readonly VersionOneNamesFault[] }
  | { readonly kind: "fields-refused"; readonly fields: readonly FieldRefused[] };

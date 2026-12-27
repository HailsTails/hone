import type {
  CheckSettingRefused,
  SettingDeclarationRefused,
} from "../../../domain/report/malformed-detail.ts";
import type {
  CheckSettingDeclarationRefusal,
  CheckSettingValueRefusal,
} from "../../../domain/settings/clause-settings/check-setting-refusal.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const SETTING_VALUE_FIELDS: FailureFieldsTable<CheckSettingValueRefusal, unknown> = {
  "not-a-text-list": ({ failure }) => [failure.setting, "must be a list of non-empty text"],
  "not-a-pattern": ({ failure }) => [
    failure.setting,
    "entry",
    JSON.stringify(failure.entry),
    "is not a regular expression:",
    failure.engine.text,
  ],
};

const SETTING_DECLARATION_FIELDS: FailureFieldsTable<CheckSettingDeclarationRefusal, unknown> = {
  "kind-disagrees": ({ failure }) => [
    failure.setting,
    "is declared",
    `${failure.declared},`,
    "but its implementation declares it",
    failure.implementation,
  ],
  "choices-on-a-list": ({ failure }) => [
    failure.setting,
    "is a",
    failure.settingKind,
    "setting, which takes no choices",
  ],
  "default-refused": ({ failure }) => [
    "the default of",
    ...mapFailureToFields({ table: SETTING_VALUE_FIELDS, wording: { failure: failure.refusal } }),
  ],
};

export const mapCheckSettingRefusedToFields = (request: {
  readonly refused: CheckSettingRefused;
}): readonly string[] => [
  `checkSettings for ${request.refused.check}:`,
  ...mapFailureToFields({
    table: SETTING_VALUE_FIELDS,
    wording: { failure: request.refused.refusal },
  }),
];

export const mapSettingDeclarationRefusedToFields = (request: {
  readonly refused: SettingDeclarationRefused;
}): readonly string[] => [
  `${request.refused.check}:`,
  ...mapFailureToFields({
    table: SETTING_DECLARATION_FIELDS,
    wording: { failure: request.refused.refusal },
  }),
];

import type {
  CheckSettingDeclarationRefusal,
  CheckSettingRefusal,
  CheckSettingRefused,
  CheckSettingValueRefusal,
  DeclaredSettingRefusal,
  SettingDeclarationRefused,
} from "../../../domain/settings/check-settings/check-setting-refusal.ts";
import { RESERVED_EDITION_SETTING } from "../../../domain/settings/check-settings/edition-pin.ts";
import { JSON_KIND_NAMES } from "../../../domain/settings/json-values/json-kind.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import { type FailureFieldsTable, mapFailureToFields } from "./failure-fields-table.ts";

const mapValuesToText = (request: { readonly values: readonly ReadonlyJsonValue[] }): string =>
  request.values.map((choice) => JSON.stringify(choice)).join(", ");

const SETTING_VALUE_FIELDS: FailureFieldsTable<CheckSettingValueRefusal> = {
  "not-a-text-list": ({ failure }) => [failure.setting, "must be a list of non-empty text"],
  "not-a-pattern": ({ failure }) => [
    failure.setting,
    "entry",
    JSON.stringify(failure.entry),
    "is not a regular expression:",
    failure.engine.text,
  ],
  "not-a-located-pattern-list": ({ failure }) => [
    failure.setting,
    'must be a list whose entries are each a regular expression or { "pattern": <regular expression>, "path": <repo-relative path> }, not',
    JSON.stringify(failure.given),
  ],
};

export const DECLARED_SETTING_FIELDS: FailureFieldsTable<DeclaredSettingRefusal> = {
  "edition-undeclared": ({ failure }) => [
    RESERVED_EDITION_SETTING,
    "must be one of",
    mapValuesToText({ values: failure.declared }),
  ],
  "settings-not-taken": () => ["takes no settings"],
  "setting-not-taken": ({ failure }) => [
    `takes no ${failure.setting};`,
    "it takes",
    failure.taken.join(", "),
  ],
  "setting-of-another-kind": ({ failure }) => [
    failure.setting,
    "must be",
    `${JSON_KIND_NAMES[failure.expected]},`,
    "as its default is",
  ],
  "setting-not-a-choice": ({ failure }) => [
    failure.setting,
    "must be one of",
    mapValuesToText({ values: failure.choices }),
  ],
};

const CHECK_SETTING_FIELDS: FailureFieldsTable<CheckSettingRefusal> = {
  ...SETTING_VALUE_FIELDS,
  ...DECLARED_SETTING_FIELDS,
};

const SETTING_DECLARATION_FIELDS: FailureFieldsTable<CheckSettingDeclarationRefusal> = {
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
    table: CHECK_SETTING_FIELDS,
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

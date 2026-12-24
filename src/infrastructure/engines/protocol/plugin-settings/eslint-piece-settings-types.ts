import type { Edition } from "../../../../domain/rule-set/edition-types.ts";
import type { JsonValue } from "../../../../domain/settings/json-values/json-value.ts";

export type RuleOptions = readonly JsonValue[];

import type { CheckAddressText } from "../../../../domain/language-layer/check-address-text.ts";

type ReusedRuleSources = readonly ["eslint", "typescript-eslint", "typescript-eslint-extended"];

export type ReusedRuleSource = ReusedRuleSources[number];

export const REUSED_RULE_SOURCES: ReusedRuleSources = [
  "eslint",
  "typescript-eslint",
  "typescript-eslint-extended",
];

export type EslintModulePieceSettings = {
  readonly pluginNamespace: string;
  readonly pluginModule: string;
  readonly reuses?: undefined;
  readonly reusesByEdition?: undefined;
  readonly rule: string;
  readonly authoredCheck?: CheckAddressText;
  readonly options?: RuleOptions;
  readonly optionsByEdition?: ReadonlyMap<Edition, RuleOptions>;
};

export type EslintReusePieceSettings = {
  readonly pluginNamespace: string;
  readonly reuses: ReusedRuleSource;
  readonly reusesByEdition?: ReadonlyMap<Edition, ReusedRuleSource>;
  readonly rule: string;
  readonly authoredCheck?: CheckAddressText;
  readonly options?: RuleOptions;
  readonly optionsByEdition?: ReadonlyMap<Edition, RuleOptions>;
};

export type EslintPieceSettings = EslintModulePieceSettings | EslintReusePieceSettings;

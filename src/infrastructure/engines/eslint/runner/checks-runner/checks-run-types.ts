import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { Specific } from "../../../../../domain/language-layer/specifics.ts";
import type { CheckScope } from "../../../../../domain/rule-set/authored-rule-set-types.ts";
import type { RuleSetIdentity } from "../../../../../domain/rule-set/rule-set-identity-types.ts";
import type { MisnamedRuleId } from "../../../../../domain/runner/checks-run-report.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { JsonValue } from "../../../../../domain/settings/json-values/json-value.ts";
import type { FolderOptions } from "../../../protocol/check-scope/folder-options.ts";
import type { RuleOptions } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";

export type { MisnamedRuleId };

export type VersionOneRuleId = { readonly ruleId: string; readonly replacedBy: readonly string[] };

export type ChecksRunFailure = RunnerFailure;

export type SelectedNamedCheck = {
  readonly ruleSet: RuleSetIdentity;
  readonly reported: readonly Specific[];
  readonly address: CheckAddressText;
  readonly symptom: string;
  readonly ruleId: string;
  readonly options: RuleOptions;
  readonly folderOptions?: readonly FolderOptions<JsonValue>[];
  readonly scope?: CheckScope;
};

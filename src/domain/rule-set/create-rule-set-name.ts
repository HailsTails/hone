import type { Result } from "../result.ts";
import type { RuleSetName } from "./identifier-types.ts";
import { isRuleSetName } from "./identifiers.ts";
import type { StaticName } from "./name-grammar-types.ts";

export type StaticRuleSetName<Text extends string> = StaticName<Text>;

export type RuleSetNameRefused = { readonly kind: "not-a-rule-set-name" };

export const createRuleSetName = <Text extends string>(
  text: StaticRuleSetName<Text>,
): Result<RuleSetName, RuleSetNameRefused> =>
  isRuleSetName(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-a-rule-set-name" } };

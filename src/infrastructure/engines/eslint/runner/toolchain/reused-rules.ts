import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { pieceRuleSchema } from "../pieces/eslint-plugin-schema.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import { RULE_WITHOUT_SOURCE } from "../pieces/rule-without-source.ts";
import type { ReusedRulesPlugin } from "./reused-rules-plugin.ts";

export type ReusedRuleSourceState =
  | { readonly state: "read"; readonly rules: ReusedRulesPlugin["rules"] }
  | { readonly state: "unread" };

export type ReusedRuleSourceStates = Readonly<Record<ReusedRuleSource, ReusedRuleSourceState>>;

const readOwnRule = (request: {
  readonly rules: ReusedRulesPlugin["rules"];
  readonly rule: string;
}): object | undefined =>
  Object.hasOwn(request.rules, request.rule) ? request.rules[request.rule] : undefined;

export const createReusedRulePort = (states: ReusedRuleSourceStates): ReusedRulePort => ({
  read: (request) => {
    const source = states[request.reuses];
    if (source.state === "unread") {
      return { outcome: "ok", value: RULE_WITHOUT_SOURCE };
    }
    const rule = pieceRuleSchema.safeParse(
      readOwnRule({ rules: source.rules, rule: request.rule }),
    );
    return rule.success
      ? { outcome: "ok", value: rule.data }
      : { outcome: "failed", error: { kind: "rule-missing", ...request } };
  },
});

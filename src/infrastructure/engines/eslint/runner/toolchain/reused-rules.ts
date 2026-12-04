import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { pieceRuleSchema } from "../pieces/eslint-plugin-schema.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import { RULE_WITHOUT_SOURCE } from "../pieces/rule-without-source.ts";

export type ReusedRuleSourceState =
  | { readonly state: "read"; readonly rules: ReadonlyMap<string, unknown> }
  | { readonly state: "unread" };

export type ReusedRuleSourceStates = Readonly<Record<ReusedRuleSource, ReusedRuleSourceState>>;

export const createReusedRulePort = (states: ReusedRuleSourceStates): ReusedRulePort => ({
  read: (request) => {
    const source = states[request.reuses];
    if (source.state === "unread") {
      return { outcome: "ok", value: RULE_WITHOUT_SOURCE };
    }
    const rule = pieceRuleSchema.safeParse(source.rules.get(request.rule));
    return rule.success
      ? { outcome: "ok", value: rule.data }
      : { outcome: "failed", error: { kind: "rule-missing", ...request } };
  },
});

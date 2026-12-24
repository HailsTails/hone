import { z } from "zod";

import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { RULE_TYPED_BY_OPTIONS } from "../../../protocol/plugin-settings/naming-type-filter.ts";
import { pieceRuleSchema } from "../pieces/eslint-plugin-schema.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRulesPlugin } from "./reused-rules-plugin.ts";

export type ReusedRuleSourceState =
  | { readonly state: "read"; readonly rules: ReusedRulesPlugin["rules"] }
  | { readonly state: "unread" };

export type ReusedRuleSourceStates = Readonly<Record<ReusedRuleSource, ReusedRuleSourceState>>;

const typedRuleSchema = z.looseObject({
  meta: z.looseObject({ docs: z.looseObject({ requiresTypeChecking: z.literal(true) }) }),
});

const readOwnRule = (request: {
  readonly rules: ReusedRulesPlugin["rules"];
  readonly rule: string;
}): object | undefined =>
  Object.hasOwn(request.rules, request.rule) ? request.rules[request.rule] : undefined;

export const createReusedRulePort = (states: ReusedRuleSourceStates): ReusedRulePort => ({
  read: (request) => {
    const source = states[request.reuses];
    if (source.state === "unread") {
      return { outcome: "failed", error: { kind: "source-unread", ...request } };
    }
    const rule = pieceRuleSchema.safeParse(
      readOwnRule({ rules: source.rules, rule: request.rule }),
    );
    if (!rule.success) {
      return { outcome: "failed", error: { kind: "rule-missing", ...request } };
    }
    return request.rule !== RULE_TYPED_BY_OPTIONS && typedRuleSchema.safeParse(rule.data).success
      ? { outcome: "failed", error: { kind: "rule-needs-types", ...request } }
      : { outcome: "ok", value: rule.data };
  },
});

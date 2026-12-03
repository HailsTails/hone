import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { pieceRuleSchema } from "../pieces/eslint-plugin-schema.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";

export type ReusedRuleSources = Readonly<Record<ReusedRuleSource, ReadonlyMap<string, unknown>>>;

export const createReusedRulePort = (sources: ReusedRuleSources): ReusedRulePort => ({
  read: (request) => {
    const rule = pieceRuleSchema.safeParse(sources[request.reuses].get(request.rule));
    return rule.success
      ? { outcome: "ok", value: rule.data }
      : { outcome: "failed", error: { kind: "rule-missing", ...request } };
  },
});

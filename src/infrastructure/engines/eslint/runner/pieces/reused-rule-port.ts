import type { Result } from "../../../../../domain/result.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { LoadedEslintPlugin } from "./eslint-plugin-schema.ts";

export type PieceRule = LoadedEslintPlugin["rules"][string];

export type ReusedRuleRequest = { readonly reuses: ReusedRuleSource; readonly rule: string };

export type ReusedRuleFailure = {
  readonly kind: "rule-missing" | "source-unread" | "rule-needs-types";
} & ReusedRuleRequest;

export type ReusedRulePort = {
  readonly read: (request: ReusedRuleRequest) => Result<PieceRule, ReusedRuleFailure>;
};

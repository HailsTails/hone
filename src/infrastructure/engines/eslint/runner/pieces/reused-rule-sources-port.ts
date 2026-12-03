import type { Result } from "../../../../../domain/result.ts";
import type {
  RunnerFailure,
  UnavailablePeers,
} from "../../../../../domain/runner/runner-failure.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { ReusedRulePort } from "./reused-rule-port.ts";

export type ReusedRuleSourceState =
  | { readonly state: "read"; readonly rules: ReadonlyMap<string, unknown> }
  | { readonly state: "unavailable"; readonly peers: UnavailablePeers }
  | { readonly state: "unread" };

export type ReusedRuleSourceStates = Readonly<Record<ReusedRuleSource, ReusedRuleSourceState>>;

export type ReusedRuleSources = {
  readonly states: ReusedRuleSourceStates;
  readonly rules: ReusedRulePort;
};

export type ReusedRuleSourcesPort = {
  readonly read: (request: {
    readonly sources: readonly ReusedRuleSource[];
  }) => Promise<Result<ReusedRuleSources, RunnerFailure>>;
};

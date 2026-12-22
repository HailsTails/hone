import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailures } from "../../../../../domain/runner/runner-failure.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { ReusedRulePort } from "./reused-rule-port.ts";

export type ReusedRuleSourcesPort = {
  readonly readPeers: (request: {
    readonly sources: readonly ReusedRuleSource[];
  }) => Promise<Result<null, RunnerFailures>>;
  readonly read: (request: {
    readonly sources: readonly ReusedRuleSource[];
  }) => Promise<Result<ReusedRulePort, RunnerFailures>>;
};

import type { Result } from "../../../../../domain/result.ts";
import type {
  RunnerFailure,
  UnavailablePeer,
} from "../../../../../domain/runner/runner-failure.ts";
import type { ReusedRuleSource } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import { pieceRuleSchema } from "../pieces/eslint-plugin-schema.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type {
  ReusedRuleSourcesPort,
  ReusedRuleSourceStates,
} from "../pieces/reused-rule-sources-port.ts";
import { RULE_WITHOUT_SOURCE } from "../pieces/rule-without-source.ts";

export const createReusedRulePort = (states: ReusedRuleSourceStates): ReusedRulePort => ({
  read: (request) => {
    const source = states[request.reuses];
    if (source.state !== "read") {
      return { outcome: "ok", value: RULE_WITHOUT_SOURCE };
    }
    const rule = pieceRuleSchema.safeParse(source.rules.get(request.rule));
    return rule.success
      ? { outcome: "ok", value: rule.data }
      : { outcome: "failed", error: { kind: "rule-missing", ...request } };
  },
});

const findUnavailablePeers = (request: {
  readonly states: ReusedRuleSourceStates;
  readonly sources: readonly ReusedRuleSource[];
}): readonly UnavailablePeer[] =>
  [...new Set(request.sources)].flatMap((source) => {
    const state = request.states[source];
    return state.state === "unavailable" ? state.peers : [];
  });

export const readRequiredReusedRules = async (request: {
  readonly sources: readonly ReusedRuleSource[];
  readonly port: ReusedRuleSourcesPort;
}): Promise<Result<ReusedRulePort, RunnerFailure>> => {
  const read = await request.port.read({ sources: request.sources });
  if (read.outcome === "failed") return read;
  const [first, ...rest] = findUnavailablePeers({ ...request, states: read.value.states });
  return first === undefined
    ? { outcome: "ok", value: read.value.rules }
    : { outcome: "failed", error: { kind: "toolchain-unavailable", peers: [first, ...rest] } };
};

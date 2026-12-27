import type { ClauseId, DisciplineId } from "../identifier-types.ts";
import type { RuleSetIdentity } from "../rule-set-identity-types.ts";

export type ClauseAddress = {
  readonly ruleSet: RuleSetIdentity;
  readonly discipline: DisciplineId;
  readonly clause: ClauseId;
};

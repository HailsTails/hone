import type { RuleSetIdentity } from "../rule-set-identity-types.ts";
import type { ClauseId, DisciplineId } from "./version-one-identifier-types.ts";

export type ClauseAddress = {
  readonly ruleSet: RuleSetIdentity;
  readonly discipline: DisciplineId;
  readonly clause: ClauseId;
};

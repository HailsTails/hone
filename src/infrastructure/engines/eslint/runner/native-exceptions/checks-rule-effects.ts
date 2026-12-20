import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import type { RuleState } from "../toolchain/eslint-config-schema.ts";
import type { UnappliedSetting } from "./projection-miss.ts";

export type CheckedFile = {
  readonly file: RepoPath;
  readonly states: readonly { readonly ruleId: string; readonly state: RuleState }[];
};

export type ProjectionEffect = "in-effect" | "not-in-effect";

export type RuleSetting = "off" | UnappliedSetting;

export type Holding = "holds" | "does-not-hold";

export type RuleTarget = {
  readonly ruleId: string;
  readonly clause: ClauseAddress;
  readonly check: string | undefined;
};

const ruleStateIn = (request: {
  readonly checked: CheckedFile;
  readonly ruleId: string;
}): RuleState | undefined =>
  request.checked.states.find((entry) => entry.ruleId === request.ruleId)?.state;

const mapRuleStateToSetting = (request: { readonly state: RuleState | undefined }): RuleSetting => {
  const { state } = request;
  if (state?.state !== "configured") {
    return "unconfigured";
  }
  return state.severity === 0 ? "off" : "on";
};

export const mapCheckedFileToSetting = (request: {
  readonly checked: CheckedFile;
  readonly ruleId: string;
}): RuleSetting => mapRuleStateToSetting({ state: ruleStateIn(request) });

export const enforcedIn = (request: {
  readonly checked: CheckedFile;
  readonly ruleId: string;
}): Holding => {
  const state = ruleStateIn(request);
  return state?.state === "configured" && state.severity === 2 ? "holds" : "does-not-hold";
};

export const enabledEverywhere = (request: {
  readonly ruleIds: readonly string[];
  readonly checked: readonly CheckedFile[];
}): ProjectionEffect =>
  request.checked.length === 0 ||
  request.ruleIds.every((ruleId) =>
    request.checked.some((checked) => ruleStateIn({ checked, ruleId })?.state === "configured"),
  )
    ? "in-effect"
    : "not-in-effect";

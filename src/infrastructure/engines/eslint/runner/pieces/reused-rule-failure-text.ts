import type { ReusedRuleFailure } from "./reused-rule-port.ts";

export const mapReusedRuleFailureToText = (request: {
  readonly failure: ReusedRuleFailure;
}): string => `the reused rule ${request.failure.rule} is not one ${request.failure.reuses} holds`;

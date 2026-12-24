import type { ReusedRuleFailure } from "./reused-rule-port.ts";

export const mapReusedRuleFailureToText = (request: {
  readonly failure: ReusedRuleFailure;
}): string => {
  const { failure } = request;
  switch (failure.kind) {
    case "rule-missing":
      return `the reused rule ${failure.rule} is not one ${failure.reuses} holds`;
    case "source-unread":
      return `the reused rule ${failure.rule} needs ${failure.reuses}, which this run did not read`;
    case "rule-needs-types":
      return `the reused rule ${failure.rule} needs type information, which the eslint engine does not give a rule; if Oxlint has the rule, run the check on the oxlint engine`;
  }
};

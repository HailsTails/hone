import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CheckNativeException } from "../../../../../domain/runner/check-observations.ts";
import type { LandingComment } from "../../../protocol/landing/landing-reading-types.ts";
import { readRule } from "../selected-rule.ts";
import { mapDisabledChecks } from "./inline.ts";
import type { ProjectionRule } from "./oxlint-projection.ts";

const mapBindingToRule = (
  binding: CheckBinding,
): Result<readonly ProjectionRule[], "unattributed"> => {
  if (binding.engine !== "oxlint") return { outcome: "ok", value: [] };
  const rule = readRule({ binding });
  return rule.outcome === "failed"
    ? { outcome: "failed", error: "unattributed" }
    : { outcome: "ok", value: [{ binding, rule: rule.value }] };
};

export const mapLandingToOxlintDirectives = (request: {
  readonly file: RepoPath;
  readonly comments: readonly LandingComment[];
  readonly bindings: readonly CheckBinding[];
}): Result<readonly CheckNativeException[], "unattributed"> => {
  const rules = gatheredOutcomes({ outcomes: request.bindings.map(mapBindingToRule) });
  if (rules.outcome === "failed") return rules;
  return {
    outcome: "ok",
    value: request.comments.flatMap(({ text, line }) =>
      mapDisabledChecks({ text, line, file: request.file, rules: rules.value }),
    ),
  };
};

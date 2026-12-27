import type { PathPort } from "../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { createRuleSetFacts } from "../../domain/rule-set/rule-set-facts.ts";
import type { RuleSetsFailure } from "../../domain/rule-set/rule-sets-failure.ts";
import type { ClauseAddress } from "../../domain/rule-set/upgrade/clause-address-types.ts";
import type { DeclaredRuleSet } from "../../domain/settings/settings-file.ts";

export const mapRuleSetToRoot = (request: {
  readonly ruleSet: ClauseAddress["ruleSet"];
  readonly ruleSets: readonly DeclaredRuleSet[];
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly path: Pick<PathPort, "join" | "resolve">;
}): Result<AbsolutePath, RuleSetsFailure> => {
  const { filesRoot, owner } = createRuleSetFacts({ ruleSet: request.ruleSet });
  if (filesRoot === "install-root") {
    return { outcome: "ok", value: request.installRoot };
  }
  const declared = request.ruleSets.find((candidate) => candidate.name === owner);
  if (declared === undefined) {
    return { outcome: "failed", error: { kind: "unknown-rule-set", name: owner } };
  }
  if (declared.location.location === "repo-root") {
    return { outcome: "ok", value: request.repoRoot };
  }
  const directory = request.path.join({ segments: [request.repoRoot, declared.location.path] });
  const resolved = request.path.resolve({ path: directory });
  return resolved.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "rule-set-invalid",
          path: directory,
          fault: { kind: "folder-unresolvable", ruleSet: declared.name },
        },
      }
    : { outcome: "ok", value: resolved.value };
};

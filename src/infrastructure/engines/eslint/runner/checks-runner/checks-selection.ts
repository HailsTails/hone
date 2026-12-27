import { gatheredOutcomes } from "../../../../../domain/gathered-outcomes.ts";
import { mapCheckToAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { qualifiedAddressOf } from "../../../../../domain/language-layer/check-address.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { mapFileToCheckReach } from "../../../protocol/check-scope/source-scope.ts";
import {
  checkRuleIdOf,
  createEslintRunChecks,
  type PluginCheck,
} from "../hone-plugin/check-rule-id.ts";
import type { ProjectedCheck } from "../projection/checks-projection.ts";
import type { SelectedNamedCheck } from "./checks-run-types.ts";

export const createSelectedNamedChecks = (request: {
  readonly checks: readonly PluginCheck[];
  readonly projected: readonly ProjectedCheck[];
}): Result<readonly SelectedNamedCheck[], RunnerFailure> => {
  const checks = createEslintRunChecks({ checks: request.checks });
  return gatheredOutcomes({
    outcomes: request.projected.map(
      (projected): Result<readonly SelectedNamedCheck[], RunnerFailure> => {
        const address = mapCheckToAddressText({
          check: { name: projected.check, symptom: { name: projected.symptom } },
        });
        const check = checks.get(qualifiedAddressOf({ ruleSet: projected.ruleSet, address }));
        return check !== undefined &&
          (projected.plugin !== undefined || checkRuleIdOf({ check }) === projected.ruleId)
          ? {
              outcome: "ok",
              value: [
                {
                  ruleSet: projected.ruleSet,
                  reported: projected.reported,
                  address,
                  symptom: projected.symptom,
                  ruleId: projected.ruleId,
                  options: projected.options,
                  ...(projected.folderOptions === undefined
                    ? {}
                    : { folderOptions: projected.folderOptions }),
                  ...(projected.scope === undefined ? {} : { scope: projected.scope }),
                },
              ],
            }
          : {
              outcome: "failed",
              error: {
                kind: "tool-failed",
                detail: { kind: "rule-without-check", ruleId: projected.ruleId },
              },
            };
      },
    ),
  });
};

export const mapFileToReachedChecks = <
  Selected extends Pick<SelectedNamedCheck, "scope">,
>(request: {
  readonly selected: readonly Selected[];
  readonly file: RepoPath;
  readonly testFiles: TestFiles;
}): readonly Selected[] =>
  request.selected.filter(
    (entry) =>
      mapFileToCheckReach({
        file: request.file,
        testFiles: request.testFiles,
        scope: entry.scope,
      }) === "reached",
  );

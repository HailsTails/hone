import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { RuleOptions } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { LintedFile } from "./linted-file.ts";

export type GovernedRule = {
  readonly ruleId: string;
  readonly options: RuleOptions;
};

export type EnabledRuleEntry = "error" | readonly ["error", ...RuleOptions];

export type GovernanceInstance = {
  readonly lintFiles: (request: {
    readonly files: readonly RepoPath[];
  }) => Promise<Result<readonly LintedFile[], RunnerFailure>>;
};

export const createEnabledRuleEntry = (request: {
  readonly options: RuleOptions;
}): EnabledRuleEntry => (request.options.length === 0 ? "error" : ["error", ...request.options]);

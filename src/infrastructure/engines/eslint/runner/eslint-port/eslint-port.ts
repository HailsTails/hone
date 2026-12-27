import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { SourceCase } from "../../../../../domain/rule-set/rule-set-types.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { CaseVerdict } from "../../../../../domain/runner/runner-result-types.ts";
import type { RuleOptions } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { LoadedEslintPlugin } from "../pieces/eslint-plugin-schema.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import type { EslintMajorBoundary } from "../toolchain/eslint-major-boundary.ts";
import type { IgnoredState, QueryInstance } from "./config-reading.ts";
import type { GovernanceInstance, GovernedRule } from "./governed-rules.ts";
import type { GovernedPlugin } from "./plugin-rule.ts";

export type EslintPort = {
  readonly boundary: EslintMajorBoundary;
  readonly reusedRuleSources: ReusedRuleSourcesPort;
  readonly createQueryInstance: (request: {
    readonly repoRoot: AbsolutePath;
    readonly configFile?: string;
  }) => QueryInstance;
  readonly createGovernanceInstance: (request: {
    readonly repoRoot: AbsolutePath;
    readonly plugins: Readonly<Record<string, GovernedPlugin>>;
    readonly rules: readonly GovernedRule[];
  }) => GovernanceInstance;
  readonly ignoredByConfig: (request: {
    readonly configFile: string;
    readonly cwd: AbsolutePath;
    readonly path: string;
  }) => Promise<Result<IgnoredState, RunnerFailure>>;
  readonly ignoredByPatterns: (request: {
    readonly cwd: AbsolutePath;
    readonly patterns: readonly string[];
    readonly paths: readonly string[];
  }) => Promise<Result<readonly IgnoredState[], RunnerFailure>>;
  readonly lintSourceCases: (request: {
    readonly cwd: AbsolutePath;
    readonly plugin: LoadedEslintPlugin;
    readonly pluginNamespace: string;
    readonly rule: string;
    readonly options: RuleOptions;
    readonly cases: readonly SourceCase[];
  }) => Promise<Result<readonly CaseVerdict[], RunnerFailure>>;
};

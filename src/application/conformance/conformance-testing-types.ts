import type { CheckAddressText } from "../../domain/language-layer/check-address-text.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { Edition } from "../../domain/rule-set/edition-types.ts";
import type { EngineId } from "../../domain/rule-set/identifier-types.ts";
import type { ToolRuleSet } from "../../domain/rule-set/rule-set-identity-types.ts";
import type { CheckBinding } from "../../domain/runner/check-binding.ts";
import type { ConformanceSetupFailure } from "../../domain/runner/conformance-setup-failure-types.ts";
import type { CheckConformanceFailure } from "../../domain/runner/conformance-types.ts";

export type { CheckConformanceFailure } from "../../domain/runner/conformance-types.ts";
export type {
  ConformanceSetupFailure,
  ConformanceSetupFailureKind,
} from "../../domain/runner/conformance-setup-failure-types.ts";

export type TeamRuleSetUnderTest = { readonly name: string; readonly root: string };

export type RuleSetUnderTest = ToolRuleSet | TeamRuleSetUnderTest;

export type CheckRequest = {
  readonly ruleSet: RuleSetUnderTest;
  readonly check: CheckAddressText;
  readonly engine: EngineId;
};

export type CaseUnderTest = {
  readonly name: string;
  readonly file: RepoPath;
  readonly source: string;
  readonly edition: Edition;
};

export type CheckUnderTest = CheckRequest & {
  readonly binding: CheckBinding;
  readonly examples: readonly CaseUnderTest[];
};

export type RunCheckConformance = (
  request: CheckRequest,
) => Promise<Result<readonly CheckConformanceFailure[], ConformanceSetupFailure>>;

export type ReadCheckUnderTest = (
  request: CheckRequest,
) => Result<CheckUnderTest, ConformanceSetupFailure>;

export type CreateRepoPath = (request: {
  readonly file: string;
}) => Result<RepoPath, ConformanceSetupFailure>;

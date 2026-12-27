import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { RuleSetIdentity } from "../rule-set/rule-set-identity-types.ts";
import type { ProgramStop } from "./program-stop.ts";
import type { NotIncludedCause, UnconfiguredCause } from "./projection-cause.ts";
import type { StaleProjectionState } from "./runner-result-types.ts";
import type { StrictnessOptions } from "./strictness.ts";
import type { TsconfigRefusal } from "./tsconfig-refusal.ts";

export type ProjectionEntry =
  | { readonly kind: "write"; readonly file: RepoPath; readonly text: string }
  | { readonly kind: "remove"; readonly file: RepoPath };

export type ProjectedFile = Extract<ProjectionEntry, { readonly kind: "write" }>;

export type AnsweredFile = {
  readonly ruleSet: RuleSetIdentity;
  readonly symptom: string;
  readonly check?: string;
  readonly file: RepoPath;
};

export type NonEmptyRuleIds = readonly [string, ...string[]];

export type MisnamedRuleId =
  | {
      readonly kind: "names-no-check";
      readonly ruleId: string;
      readonly file: RepoPath;
      readonly line: number;
      readonly text: string;
    }
  | {
      readonly kind: "version-1-id";
      readonly ruleId: string;
      readonly file: RepoPath;
      readonly line: number;
      readonly text: string;
      readonly replacedBy: NonEmptyRuleIds;
    };

export type MisnamedRuleIdKind = MisnamedRuleId["kind"];

export type ChecksProjectionProblem =
  | ChecksSliceProblem
  | { readonly state: "left-over"; readonly file: RepoPath };

export type ChecksSliceProblem =
  | { readonly file: RepoPath; readonly state: StaleProjectionState }
  | {
      readonly file: RepoPath;
      readonly state: "not-included";
      readonly cause: NotIncludedCause;
    }
  | {
      readonly file: RepoPath;
      readonly state: "unconfigured";
      readonly cause: UnconfiguredCause;
    };

export type FilesWithoutTypes =
  | { readonly reason: "no-tsconfig"; readonly file: RepoPath }
  | {
      readonly reason: "options-off";
      readonly check: CheckAddressText;
      readonly tsconfig: RepoPath;
      readonly options: StrictnessOptions;
      readonly files: number;
    }
  | {
      readonly reason: "tsconfig-invalid";
      readonly tsconfig: RepoPath;
      readonly refusal: TsconfigRefusal;
      readonly files: number;
    }
  | { readonly reason: "program-failed"; readonly stop: ProgramStop; readonly files: number };

type OptionsOff = Extract<FilesWithoutTypes, { readonly reason: "options-off" }>;

export type BoundFilesWithoutTypes =
  | Exclude<FilesWithoutTypes, OptionsOff>
  | (OptionsOff & { readonly ruleSet: RuleSetIdentity });

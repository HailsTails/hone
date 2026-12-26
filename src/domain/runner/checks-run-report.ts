import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { RuleSetIdentity } from "../rule-set/clause-address-types.ts";
import type { StaleProjectionState } from "./runner-result-types.ts";
import type { StrictnessOptions } from "./strictness.ts";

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

export type EngineInstructions = { readonly kind: "engine-instructions"; readonly detail: string };

type CommandsAfterwards = readonly ["project", "check"];

export type CommandAfterwards = CommandsAfterwards[number];

export const COMMANDS_AFTERWARDS: CommandsAfterwards = ["project", "check"];

export type ConfigurationInstructions = {
  readonly kind: "engine-instructions";
  readonly detail: string;
  readonly afterwards: CommandAfterwards;
};

export type ChecksSliceProblem =
  | { readonly file: RepoPath; readonly state: StaleProjectionState }
  | {
      readonly file: RepoPath;
      readonly state: "not-included";
      readonly recovery: EngineInstructions;
    }
  | {
      readonly file: RepoPath;
      readonly state: "unconfigured";
      readonly recovery: ConfigurationInstructions;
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
      readonly detail: string;
      readonly files: number;
    }
  | { readonly reason: "program-failed"; readonly detail: string; readonly files: number };

type OptionsOff = Extract<FilesWithoutTypes, { readonly reason: "options-off" }>;

export type BoundFilesWithoutTypes =
  | Exclude<FilesWithoutTypes, OptionsOff>
  | (OptionsOff & { readonly ruleSet: RuleSetIdentity });

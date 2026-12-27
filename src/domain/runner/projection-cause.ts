import type { RepoPath } from "../repository/repo-path-types.ts";

export type NotIncludedCause =
  | { readonly kind: "eslint-file-outside-projection" }
  | { readonly kind: "eslint-rule-unconfigured"; readonly ruleId: string }
  | {
      readonly kind: "eslint-recorded-rule-on";
      readonly recordedFile: RepoPath;
      readonly ruleId: string;
    }
  | {
      readonly kind: "eslint-recorded-rule-unconfigured";
      readonly recordedFile: RepoPath;
      readonly ruleId: string;
    }
  | { readonly kind: "oxlint-projection-not-extended" }
  | {
      readonly kind: "oxlint-override-after-projection";
      readonly config: RepoPath;
      readonly rules: readonly string[];
      readonly files: readonly string[];
    };

export type UnconfiguredCause =
  | { readonly kind: "eslint-config-absent" }
  | { readonly kind: "oxlint-config-untracked" };

import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";

export type UnappliedSetting = "on" | "unconfigured";

export type ProjectionMiss =
  | { readonly reason: "rule-unconfigured"; readonly ruleId: string }
  | {
      readonly reason: "record-unapplied";
      readonly file: RepoPath;
      readonly ruleId: string;
      readonly setting: UnappliedSetting;
    };

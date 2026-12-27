import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { CheckNativeException } from "../../runner/check-observations.ts";
import type { ScriptOptionCause } from "../../runner/runner-result-types.ts";

export type UnrecordableBecause =
  | { readonly kind: "no-check" }
  | { readonly kind: "no-run" }
  | { readonly kind: Exclude<CheckNativeException["kind"], "command-line-option"> }
  | { readonly kind: "command-line-option"; readonly cause: ScriptOptionCause };

export type UnrecordableSite = {
  readonly address: string;
  readonly file: RepoPath;
  readonly because: UnrecordableBecause;
};

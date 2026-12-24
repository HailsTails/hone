import type { ArgumentProblem } from "../report/argument-problem.ts";
import type { InstallRootCause } from "../report/install-root-cause.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";

export type NotReadyYet = { readonly thing: "command"; readonly command: string };

export type CommandLineFailure =
  | { readonly kind: "arguments-invalid"; readonly problem: ArgumentProblem }
  | {
      readonly kind: "install-root-unresolvable";
      readonly url: string;
      readonly cause: InstallRootCause;
    }
  | {
      readonly kind: "not-ready-yet";
      readonly what: NotReadyYet;
      readonly settingsFile: RepoPath;
    }
  | { readonly kind: "unexpected-error"; readonly detail: string };

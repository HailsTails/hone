import type { ExecutionFailure } from "../process/execution-failure.ts";
import type { ParserText } from "../report/parser-text.ts";

export type GitFault =
  | ParserText<"git">
  | { readonly kind: "run-failed"; readonly failure: ExecutionFailure }
  | { readonly kind: "path-not-a-repo-path"; readonly path: string }
  | { readonly kind: "commit-name-incomplete" }
  | { readonly kind: "rename-listing-incomplete" }
  | { readonly kind: "shallow-answer-unknown"; readonly answer: string }
  | { readonly kind: "commit-name-refused"; readonly text: string }
  | { readonly kind: "history-listing-incomplete" }
  | { readonly kind: "change-before-commit" };

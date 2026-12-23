import type { LoadFailure } from "../report/load-failure.ts";
import type { ParserText } from "../report/parser-text.ts";
import type { RepoPath } from "./repo-path-types.ts";

export type FoundTreeFailure =
  | {
      readonly kind: "found-tree-file-unreadable";
      readonly file: RepoPath;
      readonly detail: ParserText<"node">;
    }
  | { readonly kind: "found-tree-records-unreadable"; readonly failure: LoadFailure };

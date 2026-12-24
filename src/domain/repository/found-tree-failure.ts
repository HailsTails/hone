import type { LoadFailure } from "../command-line/load-failure.ts";
import type { RepoPath } from "./repo-path-types.ts";

export type FoundTreeFailure =
  | {
      readonly kind: "found-tree-file-unreadable";
      readonly file: RepoPath;
      readonly detail: string;
    }
  | { readonly kind: "found-tree-records-unreadable"; readonly failure: LoadFailure };

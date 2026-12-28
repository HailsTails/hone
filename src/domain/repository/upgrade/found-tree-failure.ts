import type { ExceptionRecordsReadFailure } from "../../report/upgrade/version-one-read-failure.ts";
import type { RepoPath } from "../repo-path-types.ts";

export type FoundTreeFailure =
  | {
      readonly kind: "found-tree-file-unreadable";
      readonly file: RepoPath;
      readonly detail: string;
    }
  | {
      readonly kind: "found-tree-records-unreadable";
      readonly failure: ExceptionRecordsReadFailure;
    };

import type { ParserText } from "../report/parser-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";

export type TeamConfigFault =
  | ParserText<"eslint">
  | { readonly kind: "root-config-missing"; readonly settingsFile: string }
  | {
      readonly kind: "file-config-missing";
      readonly file: RepoPath;
      readonly projectionFile: string;
    }
  | {
      readonly kind: "file-config-unlocated";
      readonly file: RepoPath;
      readonly thrown: ParserText<"eslint">;
    }
  | {
      readonly kind: "file-config-unloadable";
      readonly file: RepoPath;
      readonly configFile: string;
      readonly thrown: ParserText<"eslint">;
    }
  | {
      readonly kind: "folder-config-unloadable";
      readonly file: RepoPath;
      readonly configFile: RepoPath;
      readonly thrown: ParserText<"eslint">;
      readonly folder: string;
      readonly settingsFile: string;
    };

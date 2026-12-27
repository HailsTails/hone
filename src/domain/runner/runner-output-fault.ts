import type { FieldRefused } from "../report/field-refused.ts";
import type { ParserText } from "../report/parser-text.ts";
import type { UnconvertedText } from "../report/unconverted-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";

export type RunnerOutputFault =
  | UnconvertedText
  | {
      readonly kind: "file-config-refused";
      readonly file: RepoPath;
      readonly fields: readonly FieldRefused[];
    }
  | {
      readonly kind: "case-unlinted";
      readonly caseName: string;
      readonly messages: readonly ParserText<"eslint">[];
    };

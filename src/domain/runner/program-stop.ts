import type { ParserText } from "../report/parser-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { OxlintFault } from "./oxlint-fault.ts";

export type OxlintStop =
  | Extract<OxlintFault, { readonly kind: "oxlint-run-failed" | "oxlint-silent-exit" }>
  | {
      readonly kind: "oxlint-said";
      readonly said: readonly [ParserText<"oxlint">, ...ParserText<"oxlint">[]];
    };

export type ProgramStop =
  | {
      readonly kind: "typescript-threw";
      readonly tsconfig: RepoPath;
      readonly thrown: ParserText<"typescript">;
    }
  | {
      readonly kind: "refused-elsewhere";
      readonly file: string;
      readonly refusal: ParserText<"oxlint">;
    }
  | OxlintStop;

import type { ParserText } from "../../../src/domain/report/parser-text.ts";
import type { RunnerFailures } from "../../../src/domain/runner/runner-failure.ts";

export type ModuleNamed =
  | { readonly kind: "specifier"; readonly specifier: string }
  | { readonly kind: "unnamed" };

export type DeclarationRefusal =
  | { readonly kind: "value-exported"; readonly name: string }
  | { readonly kind: "value-re-exported"; readonly from: ModuleNamed }
  | { readonly kind: "value-imported"; readonly from: ModuleNamed }
  | { readonly kind: "module-declared"; readonly name: string }
  | { readonly kind: "import-equals"; readonly name: string }
  | { readonly kind: "namespace-exported"; readonly name: string }
  | { readonly kind: "statement-unpublishable"; readonly syntaxKind: number }
  | { readonly kind: "dropped-value-queried"; readonly name: string };

export type DiagnosticPlace =
  | { readonly kind: "file"; readonly path: string }
  | { readonly kind: "program" };

export type DeclarationDiagnostic = {
  readonly place: DiagnosticPlace;
  readonly message: ParserText<"typescript">;
};

export type DeclarationFailure =
  | { readonly kind: "typescript-unloaded"; readonly failures: RunnerFailures }
  | {
      readonly kind: "project-config-unread";
      readonly path: string;
      readonly message: ParserText<"typescript">;
    };

export type PublicationProblem =
  | { readonly kind: "emit-diagnosed"; readonly diagnostic: DeclarationDiagnostic }
  | {
      readonly kind: "statement-refused";
      readonly path: string;
      readonly refusal: DeclarationRefusal;
    }
  | { readonly kind: "reached-unemitted"; readonly path: string }
  | { readonly kind: "import-unshipped"; readonly path: string; readonly specifier: string };

export type DeclarationsUnbuilt =
  | { readonly kind: "emit-failed"; readonly failure: DeclarationFailure }
  | { readonly kind: "publication-refused"; readonly problems: readonly PublicationProblem[] };

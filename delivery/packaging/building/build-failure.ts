import type { ParserText } from "../../../src/domain/report/parser-text.ts";
import type { EffectFailure } from "../../install-proof/install-proof-ports.ts";
import type { CataloguePageFailure } from "../catalogue-pages/catalogue-page-failure.ts";
import type { LockFault } from "../published-manifest/pnpm-lock.ts";
import type { ManifestFailure } from "../published-manifest/published-manifest.ts";
import type { DeclarationsUnbuilt } from "../type-declarations/declaration-failure.ts";

export type BuildFileStep =
  | "read"
  | "write"
  | "create-folder"
  | "clear"
  | "list"
  | "stage"
  | "remove";

export type PinLockProblem =
  | { readonly kind: "pin-unheld"; readonly name: string; readonly pin: string }
  | {
      readonly kind: "pin-not-locked";
      readonly name: string;
      readonly pin: string;
      readonly locked: string;
    };

export type DeadLink = { readonly page: string; readonly target: string };

export type VersionMention = { readonly file: string; readonly mention: string };

export type UndeclaredImport = { readonly output: string; readonly specifier: string };

export type MisplacedEntry = { readonly entryPoint: string; readonly built: string };

export type BuildFailure =
  | {
      readonly kind: "file-step-failed";
      readonly step: BuildFileStep;
      readonly path: string;
      readonly detail: EffectFailure;
    }
  | { readonly kind: "stage-uncreatable"; readonly detail: EffectFailure }
  | { readonly kind: "bundle-failed"; readonly detail: string }
  | { readonly kind: "package-root-unresolved"; readonly path: string }
  | { readonly kind: "lock-unreadable"; readonly path: string; readonly fault: LockFault }
  | {
      readonly kind: "manifest-invalid";
      readonly manifest: "development" | "published";
      readonly failure: ManifestFailure;
    }
  | {
      readonly kind: "piece-invalid";
      readonly path: string;
      readonly detail: ParserText<"json" | "zod">;
    }
  | {
      readonly kind: "pins-unlocked";
      readonly lock: string;
      readonly problems: readonly PinLockProblem[];
    }
  | { readonly kind: "links-dead"; readonly links: readonly DeadLink[] }
  | { readonly kind: "versions-named"; readonly mentions: readonly VersionMention[] }
  | { readonly kind: "imports-undeclared"; readonly imports: readonly UndeclaredImport[] }
  | { readonly kind: "package-code-bundled"; readonly roots: readonly string[] }
  | { readonly kind: "entries-misplaced"; readonly entries: readonly MisplacedEntry[] }
  | { readonly kind: "catalogue-pages-unrendered"; readonly failure: CataloguePageFailure }
  | { readonly kind: "declarations-unbuilt"; readonly failure: DeclarationsUnbuilt };

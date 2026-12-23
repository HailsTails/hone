import type { ParserText } from "../../src/domain/report/parser-text.ts";
import type { UnconvertedText } from "../../src/domain/report/unconverted-text.ts";
import type { PackFailure } from "../packaging/packing/packing-failure.ts";
import type {
  CommandScript,
  JudgedStepFault,
  ManifestFault,
  NotExitedCause,
} from "./install-proof-plan.ts";
import type { EffectFailure } from "./install-proof-ports.ts";

export type ProofStep =
  | { readonly kind: "locate-package-root" }
  | { readonly kind: "read-arguments"; readonly given: readonly string[] }
  | { readonly kind: "resolve-tarball"; readonly given: string }
  | { readonly kind: "read-file"; readonly file: string }
  | { readonly kind: "settings-in"; readonly file: string }
  | { readonly kind: "create-temporary-root" }
  | { readonly kind: "remove-temporary-root" }
  | { readonly kind: "copy-tarball"; readonly given: string }
  | { readonly kind: "locate-tarball"; readonly consumer: string }
  | { readonly kind: "prepare-consumer"; readonly repo: string }
  | { readonly kind: "install-tarball"; readonly consumer: string }
  | { readonly kind: "ship-no-source"; readonly consumer: string }
  | { readonly kind: "run-from-install"; readonly consumer: string }
  | { readonly kind: "resolve-dependencies"; readonly consumer: string }
  | { readonly kind: "git"; readonly consumer: string; readonly arguments: readonly string[] }
  | { readonly kind: "command"; readonly consumer: string; readonly script: CommandScript }
  | { readonly kind: "read-consumer-file"; readonly consumer: string; readonly path: string }
  | { readonly kind: "typecheck"; readonly consumer: string; readonly project: string }
  | { readonly kind: "lint"; readonly consumer: string; readonly directory: string }
  | { readonly kind: "run-script"; readonly consumer: string; readonly script: string };

export type DependencyFault =
  | {
      readonly kind: "dependency-not-installed";
      readonly name: string;
      readonly folder: string;
      readonly cause: ParserText<"node">;
    }
  | {
      readonly kind: "dependency-manifest-invalid";
      readonly name: string;
      readonly folder: string;
      readonly fault: ManifestFault;
    }
  | { readonly kind: "range-not-caret"; readonly name: string; readonly range: string }
  | {
      readonly kind: "dependency-outside-range";
      readonly name: string;
      readonly version: string;
      readonly folder: string;
      readonly range: string;
    };

export type ProofFault =
  | UnconvertedText
  | EffectFailure
  | JudgedStepFault
  | DependencyFault
  | { readonly kind: "did-not-exit"; readonly cause: NotExitedCause }
  | { readonly kind: "exited-nonzero"; readonly exitCode: number; readonly output: string }
  | { readonly kind: "pages-missing"; readonly pages: readonly string[] }
  | { readonly kind: "reads-otherwise"; readonly expected: string; readonly actual: string }
  | {
      readonly kind: "shipped-files-unexpected";
      readonly sources: number;
      readonly modules: number;
      readonly folder: string;
    }
  | { readonly kind: "no-shared-root"; readonly path: string; readonly root: string }
  | { readonly kind: "outside-root"; readonly path: string; readonly root: string }
  | { readonly kind: "manifest-invalid"; readonly fault: ManifestFault }
  | { readonly kind: "arguments-unrecognised"; readonly option: string }
  | { readonly kind: "working-directory-unusable" };

export type ProofFailure =
  | { readonly kind: "step-failed"; readonly step: ProofStep; readonly fault: ProofFault }
  | { readonly kind: "pack-failed"; readonly failure: PackFailure };

export type ProofPass =
  | { readonly kind: "as-expected"; readonly step: ProofStep; readonly exitCode: number }
  | { readonly kind: "reads-as-expected"; readonly step: ProofStep }
  | { readonly kind: "ships-no-source"; readonly consumer: string }
  | { readonly kind: "runs-from"; readonly consumer: string; readonly location: string }
  | {
      readonly kind: "resolves-dependencies";
      readonly consumer: string;
      readonly resolved: readonly { readonly name: string; readonly version: string }[];
    };

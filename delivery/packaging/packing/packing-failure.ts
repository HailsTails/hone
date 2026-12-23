import type { FileReadResult } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { StepRun } from "../../install-proof/install-proof-plan.ts";
import type { EffectFailure } from "../../install-proof/install-proof-ports.ts";
import type { BuildFailure } from "../building/build-failure.ts";

type FileReadFailure = Extract<FileReadResult, { readonly outcome: "failed" }>["error"];

export type PackFailure =
  | { readonly kind: "build-failed"; readonly failure: BuildFailure }
  | {
      readonly kind: "pack-destination-uncreatable";
      readonly path: string;
      readonly detail: EffectFailure;
    }
  | { readonly kind: "npm-pack-failed"; readonly outputRoot: string; readonly run: StepRun }
  | { readonly kind: "tarballs-not-one"; readonly destination: string; readonly count: number };

export type ComparisonFailure =
  | { readonly kind: "builds-differ"; readonly files: readonly string[] }
  | { readonly kind: "tarballs-differ" }
  | { readonly kind: "built-file-unread"; readonly failure: FileReadFailure }
  | {
      readonly kind: "tarball-digest-unread";
      readonly path: string;
      readonly detail: EffectFailure;
    };

export type PackageCommandFailure =
  | PackFailure
  | ComparisonFailure
  | { readonly kind: "package-root-unlocated"; readonly detail: string }
  | { readonly kind: "artefacts-uncleared"; readonly path: string; readonly detail: EffectFailure }
  | { readonly kind: "temporary-root-uncreatable"; readonly detail: EffectFailure }
  | {
      readonly kind: "temporary-root-unremovable";
      readonly path: string;
      readonly detail: EffectFailure;
    };

import type { FieldRefused } from "../json-values/field-refused.ts";
import type { ExecutionFailure } from "../process/execution-failure.ts";
import type { TemporaryDirectoryFailure } from "../process/temporary-directory-failure.ts";
import type { ParserText } from "../report/parser-text.ts";
import type { OxlintOutput } from "./runner-result-types.ts";

type OxlintScopeFault =
  | { readonly kind: "oxlint-config-not-tracked"; readonly file: string }
  | { readonly kind: "oxlint-configs-share-folder"; readonly folder: string }
  | { readonly kind: "oxlint-scope-outside-repository"; readonly path: string };

type OxlintProcessFault =
  | { readonly kind: "oxlint-run-failed"; readonly failure: ExecutionFailure }
  | { readonly kind: "oxlint-silent-exit"; readonly status: number };

type OxlintOutputFault =
  | { readonly kind: "oxlint-output-empty"; readonly output: OxlintOutput }
  | {
      readonly kind: "oxlint-output-refused";
      readonly output: OxlintOutput;
      readonly fields: readonly FieldRefused[];
    }
  | {
      readonly kind: "oxlint-message-unplaced";
      readonly file: string;
      readonly message: ParserText<"oxlint">;
    }
  | { readonly kind: "oxlint-directive-unknown"; readonly file: string }
  | { readonly kind: "oxlint-finding-unrequested" }
  | { readonly kind: "oxlint-disable-unrequested"; readonly files: readonly string[] };

type OxlintMeasurementFault =
  | { readonly kind: "oxlint-request-unmeasured" }
  | { readonly kind: "oxlint-listed-files-unlinted" }
  | { readonly kind: "oxlint-selected-rules-unmeasured" }
  | { readonly kind: "oxlint-typed-rules-unmeasured" }
  | { readonly kind: "oxlint-tsconfigs-unread"; readonly detail: string };

type OxlintWorkspaceFault =
  | {
      readonly kind: "oxlint-workspace-file-unwritten";
      readonly path: string;
      readonly detail: string;
    }
  | {
      readonly kind: "oxlint-workspace-folder-uncreated";
      readonly path: string;
      readonly detail: string;
    }
  | {
      readonly kind: "temporary-directory-failed";
      readonly failure: TemporaryDirectoryFailure;
    };

export type OxlintFault =
  | OxlintScopeFault
  | OxlintProcessFault
  | OxlintOutputFault
  | OxlintMeasurementFault
  | OxlintWorkspaceFault;

import type { FieldRefused } from "../report/field-refused.ts";
import type { InstallRootCause } from "../report/install-root-cause.ts";
import type { ParserText } from "../report/parser-text.ts";
import type { UnconvertedText } from "../report/unconverted-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { OxlintFault } from "./oxlint-fault.ts";
import type { PieceFault } from "./piece-fault.ts";

export type HonePluginFault =
  | { readonly kind: "piece-unreadable"; readonly pieceFile: string; readonly detail: string }
  | { readonly kind: "piece-unbuilt"; readonly pieceFile: string; readonly fault: PieceFault }
  | { readonly kind: "check-rule-missing"; readonly ruleId: string };

export type EslintMajorUnsupported = {
  readonly kind: "eslint-major-unsupported";
  readonly version: string;
};

type ImportFault =
  | { readonly kind: "hone-plugin-unimportable"; readonly importingDirectory: string }
  | { readonly kind: "namespace-plugin-unimportable"; readonly importingDirectory: string }
  | {
      readonly kind: "reused-rules-unimportable";
      readonly reuses: string;
      readonly importingDirectory: string;
    }
  | {
      readonly kind: "plugin-source-unimportable";
      readonly namespace: string;
      readonly source: string;
      readonly importingDirectory: string;
    };

type InstallManifestFault =
  | {
      readonly kind: "install-manifest-unreadable";
      readonly manifest: string;
      readonly detail: string;
    }
  | {
      readonly kind: "install-manifest-unparseable";
      readonly manifest: string;
      readonly detail: ParserText<"json">;
    }
  | { readonly kind: "install-manifest-unnamed"; readonly manifest: string };

type SuppressionsFault =
  | {
      readonly kind: "suppressions-unparseable";
      readonly location: RepoPath;
      readonly detail: ParserText<"json">;
    }
  | {
      readonly kind: "suppressions-refused";
      readonly location: RepoPath;
      readonly fields: readonly FieldRefused[];
    }
  | {
      readonly kind: "suppression-outside-repository";
      readonly location: RepoPath;
      readonly key: string;
    };

type PackageScriptFault =
  | {
      readonly kind: "package-manifest-unparseable";
      readonly file: RepoPath;
      readonly detail: ParserText<"json">;
    }
  | {
      readonly kind: "package-manifest-refused";
      readonly file: RepoPath;
      readonly fields: readonly FieldRefused[];
    }
  | {
      readonly kind: "suppressions-location-outside-repository";
      readonly file: RepoPath;
      readonly script: string;
      readonly location: string;
    };

type ProgramFault = { readonly kind: "file-outside-program"; readonly file: RepoPath };

type ProjectionFileFault =
  | { readonly kind: "projection-unread"; readonly file: RepoPath }
  | { readonly kind: "projection-unwritten"; readonly file: RepoPath; readonly detail: string }
  | { readonly kind: "projection-unremoved"; readonly file: RepoPath; readonly detail: string };

export type ToolFault =
  | UnconvertedText
  | ParserText<"eslint" | "oxlint" | "typescript">
  | OxlintFault
  | HonePluginFault
  | EslintMajorUnsupported
  | ImportFault
  | InstallManifestFault
  | SuppressionsFault
  | PackageScriptFault
  | ProjectionFileFault
  | ProgramFault
  | {
      readonly kind: "namespace-plugin-unbuilt";
      readonly namespace: string;
      readonly fault: PieceFault;
    }
  | { readonly kind: "working-directory-unusable"; readonly path: string }
  | {
      readonly kind: "install-root-unresolvable";
      readonly url: string;
      readonly cause: InstallRootCause;
    }
  | { readonly kind: "version-one-plugin-missing"; readonly namespace: string }
  | { readonly kind: "rule-enabled-twice"; readonly namespace: string; readonly rule: string }
  | { readonly kind: "rule-without-check"; readonly ruleId: string }
  | { readonly kind: "check-not-on-eslint"; readonly address: string }
  | { readonly kind: "linted-outside-repository"; readonly path: string }
  | { readonly kind: "inline-config-unreadable"; readonly file: RepoPath }
  | { readonly kind: "case-inline-config-unreadable"; readonly caseName: string };

import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { ParserText } from "../report/parser-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";

export type ConfigDiagnostic = {
  readonly code: number;
  readonly message: ParserText<"typescript">;
};

export type UnresolvedReference =
  | { readonly kind: "reference-missing"; readonly reference: string }
  | {
      readonly kind: "reference-ambiguous";
      readonly reference: RepoPath;
      readonly matches: readonly [RepoPath, ...RepoPath[]];
    }
  | { readonly kind: "reference-cycle"; readonly chain: readonly [RepoPath, ...RepoPath[]] }
  | {
      readonly kind: "config-diagnostic";
      readonly diagnostics: readonly [ConfigDiagnostic, ...ConfigDiagnostic[]];
    };

export type ReferenceFault = Exclude<UnresolvedReference, { readonly kind: "config-diagnostic" }>;

export type Remedy = { readonly form: string } | { readonly unresolved: UnresolvedReference };

type UnreadableScriptForms = readonly ["here-document", "command-substitution"];

export type UnreadableScriptForm = UnreadableScriptForms[number];

export const UNREADABLE_SCRIPT_FORMS: UnreadableScriptForms = [
  "here-document",
  "command-substitution",
];

export type ScriptOptionCause =
  | { readonly kind: "weakens-run" }
  | {
      readonly kind: "after-another-command";
      readonly command: string;
      readonly invocation: string;
    }
  | { readonly kind: "wrapped"; readonly command: string; readonly wrapper: string }
  | { readonly kind: "unreadable"; readonly command: string }
  | {
      readonly kind: "unreadable-form";
      readonly command: string;
      readonly form: UnreadableScriptForm;
    };

type StaleProjectionStates = readonly ["missing", "out-of-date"];

export type StaleProjectionState = StaleProjectionStates[number];

export const STALE_PROJECTION_STATES: StaleProjectionStates = ["missing", "out-of-date"];

type OxlintOutputs = readonly ["diagnostics", "configuration", "rules"];

export type OxlintOutput = OxlintOutputs[number];

export const OXLINT_OUTPUTS: OxlintOutputs = ["diagnostics", "configuration", "rules"];

export type CaseVerdict = {
  readonly caseName: string;
  readonly flaggedLines: readonly number[];
};

export type CheckCaseVerdict = {
  readonly check: CheckAddressText;
  readonly caseName: string;
  readonly flaggedLines: readonly number[];
};

type ProjectionWriteEffects = readonly ["written", "unchanged", "removed", "left-in-place"];

export type ProjectionWriteEffect = ProjectionWriteEffects[number];

export const PROJECTION_WRITE_EFFECTS: ProjectionWriteEffects = [
  "written",
  "unchanged",
  "removed",
  "left-in-place",
];

export type ProjectionWrite = {
  readonly path: RepoPath;
  readonly effect: ProjectionWriteEffect;
};

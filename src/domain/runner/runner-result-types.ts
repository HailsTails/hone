import type { Anchor } from "../finding/anchor.ts";
import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { ReportedSpecifics } from "../language-layer/specifics.ts";
import type { ParserText } from "../report/parser-text.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { ClauseAddress } from "../rule-set/clause-address-types.ts";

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

export type MeasuredPair = {
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
};

export type Hit = {
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
  readonly anchor: Anchor;
  readonly snippet: string;
  readonly remedy?: Remedy;
  readonly specifics?: ReportedSpecifics;
  readonly check?: string;
};

export type InlineReach = "one-clause" | "every-selected-clause";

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

export type NativeException =
  | {
      readonly kind: "ignore";
      readonly check?: string;
      readonly clause: ClauseAddress;
      readonly file: RepoPath;
    }
  | {
      readonly kind: "config-override";
      readonly check?: string;
      readonly clause: ClauseAddress;
      readonly file: RepoPath;
    }
  | {
      readonly kind: "suppression-entry";
      readonly check?: string;
      readonly clause: ClauseAddress;
      readonly file: RepoPath;
      readonly location: RepoPath;
    }
  | {
      readonly kind: "inline-disable";
      readonly check?: string;
      readonly clause: ClauseAddress;
      readonly file: RepoPath;
      readonly line: number;
      readonly text: string;
      readonly reach: InlineReach;
    }
  | {
      readonly kind: "inline-rule-config";
      readonly check?: string;
      readonly clause: ClauseAddress;
      readonly file: RepoPath;
      readonly line: number;
      readonly text: string;
    }
  | {
      readonly kind: "command-line-option";
      readonly check?: string;
      readonly clause: ClauseAddress;
      readonly location: RepoPath;
      readonly script: string;
      readonly option: string;
      readonly cause: ScriptOptionCause;
    };

export type InlineDisable = Extract<NativeException, { readonly kind: "inline-disable" }>;

export type ProjectionState = "current" | "out-of-date" | "missing" | "not-included";

type StaleProjectionStates = readonly [
  Extract<ProjectionState, "missing">,
  Extract<ProjectionState, "out-of-date">,
];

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

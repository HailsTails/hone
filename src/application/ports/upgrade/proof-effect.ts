import type { ParserText } from "../../../domain/report/parser-text.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { ProofWrite, Unrestored } from "./proof-outcome.ts";

export type ProofEffect =
  | { readonly kind: "create-directory"; readonly path: AbsolutePath }
  | { readonly kind: "create-file"; readonly path: AbsolutePath; readonly text: string }
  | {
      readonly kind: "replace-file";
      readonly path: AbsolutePath;
      readonly text: string;
      readonly original: string;
    }
  | {
      readonly kind: "remove-restorable-file";
      readonly path: AbsolutePath;
      readonly original: string;
    };

export type RemovalEffect =
  | { readonly kind: "remove-file"; readonly path: AbsolutePath }
  | { readonly kind: "remove-directory-if-empty"; readonly path: AbsolutePath };

export type AppliedEffect<Effect> = { readonly effect: Effect; readonly outcome: "applied" };

export type FailedEffect<Effect> = {
  readonly effect: Effect;
  readonly outcome: "failed";
  readonly detail: ParserText<"node">;
};

export type StoppedEffect =
  | {
      readonly effect: Extract<ProofEffect, { readonly kind: "create-file" }>;
      readonly outcome: "already-exists";
    }
  | FailedEffect<ProofEffect>;

export type SettledRemoval =
  | AppliedEffect<RemovalEffect>
  | {
      readonly effect: Extract<RemovalEffect, { readonly kind: "remove-directory-if-empty" }>;
      readonly outcome: "kept";
    };

export type AppliedInOrder<Settled, Stopped> =
  | { readonly outcome: "all-applied"; readonly settled: readonly Settled[] }
  | {
      readonly outcome: "stopped";
      readonly settled: readonly Settled[];
      readonly stopped: Stopped;
    };

export type EffectsApplied = AppliedInOrder<AppliedEffect<ProofEffect>, StoppedEffect>;

export type RemovalsApplied = AppliedInOrder<SettledRemoval, FailedEffect<RemovalEffect>>;

export type ProofEffects = {
  readonly apply: (request: { readonly effects: readonly ProofEffect[] }) => EffectsApplied;
  readonly undo: (request: { readonly writes: readonly ProofWrite[] }) => readonly Unrestored[];
};

export type RemovalEffects = {
  readonly remove: (request: { readonly effects: readonly RemovalEffect[] }) => RemovalsApplied;
};

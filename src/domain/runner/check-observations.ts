import type { Anchor } from "../finding/anchor.ts";
import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { ReportedSpecifics } from "../language-layer/specifics.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { JudgingCasing } from "../settings/judging-casing.ts";
import type { JudgingTestFiles } from "../settings/judging-test-files.ts";
import type { CheckBinding } from "./check-binding.ts";
import type { Remedy, ScriptOptionCause } from "./runner-result-types.ts";

export type CheckMeasurement = {
  readonly check: CheckAddressText;
  readonly file: RepoPath;
};

export type CheckHit = CheckMeasurement & {
  readonly anchor: Anchor;
  readonly snippet: string;
  readonly remedy?: Remedy;
  readonly specifics?: ReportedSpecifics;
  readonly alsoWrittenIn?: OtherWriters;
};

export type OtherWriters = {
  readonly files: readonly [RepoPath, ...RepoPath[]];
  readonly more: number;
};

type ObservedPairs = readonly ["hit", "measured", "inapplicable"];

export type ObservedPair = ObservedPairs[number];

export const OBSERVED_PAIRS: ObservedPairs = ["hit", "measured", "inapplicable"];

type DirectiveExtents = readonly ["lines", "to-end-of-file"];

export type DirectiveExtent = DirectiveExtents[number];

export const DIRECTIVE_EXTENTS: DirectiveExtents = ["lines", "to-end-of-file"];

type CheckInlineReaches = readonly ["one-check", "every-selected-check"];

export type CheckInlineReach = CheckInlineReaches[number];

export const CHECK_INLINE_REACHES: CheckInlineReaches = ["one-check", "every-selected-check"];

type CheckInlineDirective = CheckMeasurement & {
  readonly line: number;
  readonly text: string;
};

export type CheckNativeException =
  | (CheckMeasurement & { readonly kind: "ignore" })
  | (CheckMeasurement & { readonly kind: "config-override" })
  | (CheckMeasurement & { readonly kind: "suppression-entry"; readonly location: RepoPath })
  | (CheckInlineDirective & {
      readonly kind: "inline-disable";
      readonly reach: CheckInlineReach;
      readonly extent: DirectiveExtent;
    })
  | (CheckInlineDirective & { readonly kind: "inline-rule-config" })
  | {
      readonly kind: "command-line-option";
      readonly check: CheckAddressText;
      readonly location: RepoPath;
      readonly script: string;
      readonly option: string;
      readonly cause: ScriptOptionCause;
    };

type BoundCheck = Pick<CheckBinding, "ruleSet">;

export type BoundCheckMeasurement = CheckMeasurement & BoundCheck;

export type JudgingConvention = JudgingCasing | JudgingTestFiles;

export type BoundCheckHit = CheckHit & BoundCheck & { readonly judgedBy?: JudgingConvention };

export type BoundCheckException = CheckNativeException & BoundCheck;

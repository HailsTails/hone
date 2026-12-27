import type { Anchor } from "../../finding/anchor.ts";
import type { ReportedSpecifics } from "../../language-layer/specifics.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";
import type { Remedy, ScriptOptionCause } from "../../runner/runner-result-types.ts";

type Hit = {
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
  readonly anchor: Anchor;
  readonly snippet: string;
  readonly remedy?: Remedy;
  readonly specifics?: ReportedSpecifics;
  readonly check?: string;
};

type InlineReach = "one-clause" | "every-selected-clause";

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

export type Finding = Hit & { readonly mechanism: EngineId };

export type GovernedRun = {
  readonly mechanism: EngineId;
  readonly nativeExceptions: readonly NativeException[];
  readonly coverableKinds: readonly NativeException["kind"][];
};

export type AttributedNativeException = NativeException & {
  readonly mechanism: EngineId;
};

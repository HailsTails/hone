import type { ParserText } from "../report/parser-text.ts";
import type { Result } from "../result.ts";
import type { PieceFailure } from "./piece-failure-types.ts";
import type { PieceFault } from "./piece-fault.ts";
import type { RunnerOutputFault } from "./runner-output-fault.ts";
import type { TeamConfigFault } from "./team-config-fault.ts";
import type { ToolFault } from "./tool-fault.ts";

type PeerKinds = readonly ["required", "optional"];

export type PeerKind = PeerKinds[number];

export const PEER_KINDS: PeerKinds = ["required", "optional"];

export type FoundPeer =
  | { readonly state: "not-installed" }
  | { readonly state: "installed"; readonly version: string }
  | { readonly state: "unloadable"; readonly detail: string }
  | { readonly state: "manifest-unparseable"; readonly detail: ParserText<"json"> }
  | { readonly state: "manifest-unversioned" };

export type UnavailablePeer = {
  readonly packageName: string;
  readonly peer: PeerKind;
  readonly supported: string;
  readonly found: FoundPeer;
};

export type UnavailablePeers = readonly [UnavailablePeer, ...UnavailablePeer[]];

export type RenamedMember = { readonly old: string; readonly current: string };

export type PieceOnOldNames = {
  readonly pieceRoot: string;
  readonly renamed: readonly RenamedMember[];
};

export type RunnerFailure =
  | Exclude<PieceFailure, { readonly kind: "piece-invalid" }>
  | { readonly kind: "piece-invalid"; readonly pieceRoot: string; readonly detail: PieceFault }
  | { readonly kind: "pieces-on-old-names"; readonly pieces: readonly PieceOnOldNames[] }
  | { readonly kind: "pieces-on-old-entry"; readonly pieceRoots: readonly string[] }
  | { readonly kind: "tool-failed"; readonly detail: ToolFault }
  | { readonly kind: "plugin-conflict"; readonly detail: ParserText<"eslint"> }
  | { readonly kind: "team-config-unloadable"; readonly detail: TeamConfigFault }
  | { readonly kind: "runner-invalid-output"; readonly detail: RunnerOutputFault }
  | { readonly kind: "case-alongside-unsupported"; readonly caseName: string }
  | { readonly kind: "toolchain-unavailable"; readonly peers: UnavailablePeers }
  | {
      readonly kind: "toolchain-shadowed";
      readonly packageName: string;
      readonly location: string;
      readonly installRoot: string;
    };

export type RunnerFailures = readonly [RunnerFailure, ...RunnerFailure[]];

export type RunnerOutcome<Value> = Result<Value, RunnerFailure>;

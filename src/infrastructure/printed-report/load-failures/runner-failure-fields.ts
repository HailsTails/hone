import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type {
  RunnerFailure,
  UnavailablePeer,
  UnavailablePeers,
} from "../../../domain/runner/runner-failure.ts";
import {
  NOT_INSTALLED,
  versionSupport,
} from "../../engines/protocol/toolchain/toolchain-requirement.ts";
import { TYPESCRIPT_7_LINE } from "../../engines/protocol/toolchain/typescript-peer-requirement.ts";
import { counted } from "../printed-text.ts";

const SUPPORTED_VERSION_REPAIR =
  "add a supported version to the devDependencies of the repository root";

const EACH_SUPPORTED_VERSION_REPAIR =
  "add a supported version of each to the devDependencies of the repository root";

const TYPESCRIPT_7_REPAIR =
  "TypeScript 7 runs beside Hone with TypeScript 6 installed as typescript and TypeScript 7 as @typescript/native, as ADOPTING.md step 2a shows";

const unavailablePeerRepair = (request: { readonly peer: UnavailablePeer }): string =>
  request.peer.peer === "required" && request.peer.found === NOT_INSTALLED
    ? `${request.peer.packageName} is a required peer of ${TOOL_IDENTITY.packageName}, so this install is incomplete; ${SUPPORTED_VERSION_REPAIR} and reinstall`
    : SUPPORTED_VERSION_REPAIR;

const unavailablePeersRepair = (request: { readonly peers: UnavailablePeers }): string => {
  const [first, ...rest] = request.peers;
  const typescript7 = request.peers.find(
    ({ packageName, found }) =>
      packageName === TYPESCRIPT_7_LINE.packageName &&
      versionSupport({ requirement: TYPESCRIPT_7_LINE, version: found }) === "supported",
  );
  if (typescript7 !== undefined) return TYPESCRIPT_7_REPAIR;
  return rest.length === 0 ? unavailablePeerRepair({ peer: first }) : EACH_SUPPORTED_VERSION_REPAIR;
};

const unavailablePeerText = (request: { readonly peer: UnavailablePeer }): string =>
  `${request.peer.packageName} found ${request.peer.found}, supported ${request.peer.supported}`;

export const mapRunnerFailureToFields = (request: {
  readonly failure: RunnerFailure;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "piece-invalid":
      return [failure.kind, failure.pieceRoot, failure.detail];
    case "pieces-on-old-names":
      return [
        failure.kind,
        ...failure.pieces.map(
          ({ pieceRoot, renamed }) =>
            `${pieceRoot} (${renamed.map(({ old, current }) => `${old} is ${current}`).join(", ")}):`,
        ),
        `${counted({ count: failure.pieces.length, noun: "piece" })} on version 2 walker contract names; rename every member that MIGRATING.md section 21 step 11 lists`,
      ];
    case "file-unreadable":
    case "file-unparseable":
      return [failure.kind, failure.file, failure.detail];
    case "toolchain-unavailable":
      return [
        failure.kind,
        `${failure.peers.map((peer) => unavailablePeerText({ peer })).join("; ")}: ${unavailablePeersRepair({ peers: failure.peers })}`,
      ];
    case "toolchain-shadowed":
      return [
        failure.kind,
        failure.packageName,
        `resolved from ${failure.location} inside the core install ${failure.installRoot}: delete ${failure.installRoot}/node_modules, then reinstall the package with the repository's package manager, so the repository's own copy is used`,
      ];
    case "tool-failed":
    case "plugin-conflict":
    case "team-config-unloadable":
    case "runner-invalid-output":
      return [failure.kind, failure.detail];
  }
};

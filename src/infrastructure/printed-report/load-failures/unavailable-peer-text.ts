import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { UnavailablePeer, UnavailablePeers } from "../../../domain/runner/runner-failure.ts";
import { NOT_INSTALLED } from "../../engines/protocol/toolchain/toolchain-requirement.ts";

const SUPPORTED_VERSION_REPAIR =
  "add a supported version to the devDependencies of the repository root";

const EACH_SUPPORTED_VERSION_REPAIR =
  "add a supported version of each to the devDependencies of the repository root";

const unavailablePeerRepair = (request: { readonly peer: UnavailablePeer }): string =>
  request.peer.peer === "required" && request.peer.found === NOT_INSTALLED
    ? `${request.peer.packageName} is a required peer of ${TOOL_IDENTITY.packageName}, so this install is incomplete; ${SUPPORTED_VERSION_REPAIR} and reinstall`
    : SUPPORTED_VERSION_REPAIR;

const unavailablePeersRepair = (request: { readonly peers: UnavailablePeers }): string => {
  const [first, ...rest] = request.peers;
  return rest.length === 0 ? unavailablePeerRepair({ peer: first }) : EACH_SUPPORTED_VERSION_REPAIR;
};

const unavailablePeerText = (request: { readonly peer: UnavailablePeer }): string =>
  `${request.peer.packageName} found ${request.peer.found}, supported ${request.peer.supported}`;

export const mapUnavailablePeersToText = (request: { readonly peers: UnavailablePeers }): string =>
  `${request.peers.map((peer) => unavailablePeerText({ peer })).join("; ")}: ${unavailablePeersRepair(request)}`;

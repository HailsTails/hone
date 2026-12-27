import type { UnavailablePeer, UnavailablePeers } from "../../../domain/runner/runner-failure.ts";
import { versionSupport } from "../../engines/protocol/toolchain/toolchain-requirement.ts";
import { TYPESCRIPT_7_LINE } from "../../engines/protocol/toolchain/typescript-peer-requirement.ts";

export type ToolchainRepair =
  | { readonly repair: "run-typescript-6-beside-7" }
  | { readonly repair: "complete-the-install"; readonly packageName: string }
  | { readonly repair: "add-a-supported-version" }
  | { readonly repair: "add-a-supported-version-of-each" }
  | { readonly repair: "reinstall-the-dependencies" };

const PEER_STATE_FIXES: Readonly<
  Record<UnavailablePeer["found"]["state"], "supply-the-package" | "reinstall-the-package">
> = {
  "not-installed": "supply-the-package",
  installed: "supply-the-package",
  unloadable: "reinstall-the-package",
  "manifest-unparseable": "reinstall-the-package",
  "manifest-unversioned": "reinstall-the-package",
};

const mapMissingPeerToRepair = (request: { readonly peer: UnavailablePeer }): ToolchainRepair =>
  request.peer.peer === "required" && request.peer.found.state === "not-installed"
    ? { repair: "complete-the-install", packageName: request.peer.packageName }
    : { repair: "add-a-supported-version" };

const mapMissingPeersToRepairs = (request: {
  readonly peers: readonly UnavailablePeer[];
}): readonly ToolchainRepair[] => {
  const [first, ...rest] = request.peers;
  if (first === undefined) return [];
  return [
    rest.length === 0
      ? mapMissingPeerToRepair({ peer: first })
      : { repair: "add-a-supported-version-of-each" },
  ];
};

export const mapPeersToRepairs = (request: {
  readonly peers: UnavailablePeers;
}): readonly ToolchainRepair[] => {
  const typescript7 = request.peers.find(
    ({ packageName, found }) =>
      packageName === TYPESCRIPT_7_LINE.packageName &&
      found.state === "installed" &&
      versionSupport({ requirement: TYPESCRIPT_7_LINE, version: found.version }) === "supported",
  );
  if (typescript7 !== undefined) return [{ repair: "run-typescript-6-beside-7" }];
  const broken = request.peers.filter(
    ({ found }) => PEER_STATE_FIXES[found.state] === "reinstall-the-package",
  );
  const missingOrMisversioned = request.peers.filter(
    ({ found }) => PEER_STATE_FIXES[found.state] === "supply-the-package",
  );
  const reinstall: readonly ToolchainRepair[] =
    broken.length === 0 ? [] : [{ repair: "reinstall-the-dependencies" }];
  return [...mapMissingPeersToRepairs({ peers: missingOrMisversioned }), ...reinstall];
};

import { DOC_PAGES, mapDocPageToText } from "../../../domain/report/doc-page.ts";
import type {
  FoundPeer,
  RunnerFailure,
  UnavailablePeer,
  UnavailablePeers,
} from "../../../domain/runner/runner-failure.ts";
import { counted } from "../printed-text.ts";
import { mapToolchainRepairToText } from "./toolchain-repair-text.ts";
import { mapPeersToRepairs } from "./toolchain-repair.ts";

const mapFoundPeerToText = (request: { readonly found: FoundPeer }): string => {
  const { found } = request;
  switch (found.state) {
    case "not-installed":
      return "not installed";
    case "installed":
      return found.version;
    case "unloadable":
      return `unloadable: ${found.detail}`;
  }
};

const unavailablePeerText = (request: { readonly peer: UnavailablePeer }): string =>
  `${request.peer.packageName} found ${mapFoundPeerToText({ found: request.peer.found })}, supported ${request.peer.supported}`;

const mapPeersToRepairsText = (request: { readonly peers: UnavailablePeers }): string =>
  mapPeersToRepairs(request)
    .map((repair) => mapToolchainRepairToText({ repair }))
    .join("; ");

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
        `${counted({ count: failure.pieces.length, noun: "piece" })} on version 2 walker contract names; rename every member that ${mapDocPageToText({ page: DOC_PAGES.versionThree })} lists`,
      ];
    case "file-unreadable":
    case "file-unparseable":
      return [failure.kind, failure.file, failure.detail];
    case "toolchain-unavailable":
      return [
        failure.kind,
        `${failure.peers.map((peer) => unavailablePeerText({ peer })).join("; ")}: ${mapPeersToRepairsText({ peers: failure.peers })}`,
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

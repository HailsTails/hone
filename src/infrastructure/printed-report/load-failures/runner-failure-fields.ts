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

type SettingReadFailure = Extract<
  RunnerFailure,
  { readonly kind: "setting-undeclared" | "setting-kind-undeclared" | "setting-kind-unknown" }
>;

const mapSettingFailureToText = (request: { readonly failure: SettingReadFailure }): string => {
  const { failure } = request;
  switch (failure.kind) {
    case "setting-undeclared":
      return `${failure.check} declares no ${failure.settingKind} setting ${failure.setting}`;
    case "setting-kind-undeclared":
      return `${failure.check} reads ${failure.setting} as a ${failure.settingKind}: give ${failure.setting} "kind": "${failure.settingKind}" under checkSettings in piece.json`;
    case "setting-kind-unknown":
      return `${failure.check} reads ${failure.setting} with no known kind: pass readCheckSetting a kind of value, text-list or pattern-list`;
  }
};

export const mapRunnerFailureToFields = (request: {
  readonly failure: RunnerFailure;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "piece-invalid":
      return [failure.kind, failure.pieceRoot, failure.detail];
    case "setting-undeclared":
    case "setting-kind-undeclared":
    case "setting-kind-unknown":
      return [failure.kind, failure.pieceRoot, mapSettingFailureToText({ failure })];
    case "pieces-on-old-entry":
      return [
        failure.kind,
        ...failure.pieceRoots.map((pieceRoot) => `${pieceRoot}:`),
        `${counted({ count: failure.pieceRoots.length, noun: "piece" })} on the old walker entry: rename check.createCheck to check.createPreparedCheck; read each setting with readCheckSetting({ binding, name, kind }) from @hailstails/hone/walker in place of binding.checkSettings, where kind is value, text-list or pattern-list; and give each list setting its kind under checkSettings in piece.json, such as "kind": "text-list"`,
      ];
    case "pieces-on-old-names":
      return [
        failure.kind,
        ...failure.pieces.map(
          ({ pieceRoot, renamed }) =>
            `${pieceRoot} (${renamed.map(({ old, current }) => `${old} is ${current}`).join(", ")}):`,
        ),
        `${counted({ count: failure.pieces.length, noun: "piece" })} on version 2 walker contract names; rename every member that ${mapDocPageToText({ page: DOC_PAGES.versionThree })} lists, and read each setting with readCheckSetting({ binding, name, kind }) in place of binding.checkSettings, as it describes`,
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
    case "case-alongside-unsupported":
      return [
        failure.kind,
        failure.caseName,
        "this engine runs a case on its own file only: write the case without alongside files",
      ];
    case "tool-failed":
    case "plugin-conflict":
    case "team-config-unloadable":
    case "runner-invalid-output":
      return [failure.kind, failure.detail];
  }
};

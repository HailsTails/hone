import { DOC_PAGES, mapDocPageToText } from "../../../domain/report/doc-page.ts";
import { CHECK_SETTING_KINDS } from "../../../domain/rule-set/authored-rule-set-types.ts";
import type { DiskTextFault } from "../../../domain/runner/piece-failure-types.ts";
import type {
  FoundPeer,
  PeerUnloadable,
  RunnerFailure,
  UnavailablePeer,
  UnavailablePeers,
} from "../../../domain/runner/runner-failure.ts";
import { counted } from "../printed-text.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
  mapFailureToText,
} from "./failure-fields-table.ts";
import { PIECE_FAULT_FIELDS } from "./piece-fault-fields.ts";
import { RUNNER_OUTPUT_FAULT_FIELDS } from "./runner-output-fault-fields.ts";
import { TEAM_CONFIG_FAULT_FIELDS } from "./team-config-fault-fields.ts";
import { TOOL_FAULT_FIELDS } from "./tool-fault-fields.ts";
import { mapToolchainRepairToText } from "./toolchain-repair-text.ts";
import { mapPeersToRepairs } from "./toolchain-repair.ts";

const DISK_TEXT_FAULT_FIELDS: FailureFieldsTable<DiskTextFault, unknown> = {
  "parser-text": ({ failure }) => [failure.text],
  "not-a-file": ({ failure }) => [`${failure.path} is not a file`],
};

const PEER_UNLOADABLE_FIELDS: FailureFieldsTable<PeerUnloadable, unknown> = {
  "parser-text": ({ failure }) => [failure.text],
  unconverted: ({ failure }) => [failure.text],
  "manifest-invalid": () => ["invalid package manifest"],
  "package-unlocatable": ({ failure }) => [`${failure.url} (${failure.detail})`],
};

const mapFoundPeerToText = (request: { readonly found: FoundPeer }): string => {
  const { found } = request;
  switch (found.state) {
    case "not-installed":
      return "not installed";
    case "installed":
      return found.version;
    case "unloadable":
      return `unloadable: ${mapFailureToText({ table: PEER_UNLOADABLE_FIELDS, wording: { failure: found.cause } })}`;
  }
};

const unavailablePeerText = (request: { readonly peer: UnavailablePeer }): string =>
  `${request.peer.packageName} found ${mapFoundPeerToText({ found: request.peer.found })}, supported ${request.peer.supported}`;

const mapPeersToRepairsText = (request: { readonly peers: UnavailablePeers }): string =>
  mapPeersToRepairs(request)
    .map((repair) => mapToolchainRepairToText({ repair }))
    .join("; ");

const RUNNER_FAILURE_FIELDS: FailureFieldsTable<RunnerFailure, unknown> = {
  "piece-invalid": ({ failure }) => [
    failure.pieceRoot,
    mapFailureToText({ table: PIECE_FAULT_FIELDS, wording: { failure: failure.detail } }),
  ],
  "setting-undeclared": ({ failure }) => [
    failure.pieceRoot,
    `${failure.check} declares no ${failure.settingKind} setting ${failure.setting}`,
  ],
  "setting-kind-undeclared": ({ failure }) => [
    failure.pieceRoot,
    `${failure.check} reads ${failure.setting} as a ${failure.settingKind}: give ${failure.setting} "kind": "${failure.settingKind}" under checkSettings in piece.json`,
  ],
  "setting-kind-unknown": ({ failure }) => [
    failure.pieceRoot,
    `${failure.check} reads ${failure.setting} with no known kind: pass readCheckSetting a kind that is one of ${CHECK_SETTING_KINDS.join(", ")}`,
  ],
  "pieces-on-old-entry": ({ failure }) => [
    ...failure.pieceRoots.map((pieceRoot) => `${pieceRoot}:`),
    `${counted({ count: failure.pieceRoots.length, noun: "piece" })} on the old walker entry: rename check.createCheck to check.createPreparedCheck; read each setting with readCheckSetting({ binding, name, kind }) from @hailstails/hone/walker in place of binding.checkSettings, where kind is one of ${CHECK_SETTING_KINDS.join(", ")}; and give each list setting its kind under checkSettings in piece.json, such as "kind": "text-list"`,
  ],
  "pieces-on-old-names": ({ failure }) => [
    ...failure.pieces.map(
      ({ pieceRoot, renamed }) =>
        `${pieceRoot} (${renamed.map(({ old, current }) => `${old} is ${current}`).join(", ")}):`,
    ),
    `${counted({ count: failure.pieces.length, noun: "piece" })} on version 2 walker contract names; rename every member that ${mapDocPageToText({ page: DOC_PAGES.versionThree })} lists, and read each setting with readCheckSetting({ binding, name, kind }) in place of binding.checkSettings, as it describes`,
  ],
  "file-unreadable": ({ failure }) => [
    failure.file,
    mapFailureToText({ table: DISK_TEXT_FAULT_FIELDS, wording: { failure: failure.detail } }),
  ],
  "file-unparseable": ({ failure }) => [failure.file, failure.detail],
  "toolchain-unavailable": ({ failure }) => [
    `${failure.peers.map((peer) => unavailablePeerText({ peer })).join("; ")}: ${mapPeersToRepairsText({ peers: failure.peers })}`,
  ],
  "toolchain-shadowed": ({ failure }) => [
    failure.packageName,
    `resolved from ${failure.location} inside the core install ${failure.installRoot}: delete ${failure.installRoot}/node_modules, then reinstall the package with the repository's package manager, so the repository's own copy is used`,
  ],
  "tool-failed": ({ failure }) => [
    mapFailureToText({ table: TOOL_FAULT_FIELDS, wording: { failure: failure.detail } }),
  ],
  "plugin-conflict": ({ failure }) => [failure.detail.text],
  "team-config-unloadable": ({ failure }) => [
    mapFailureToText({ table: TEAM_CONFIG_FAULT_FIELDS, wording: { failure: failure.detail } }),
  ],
  "runner-invalid-output": ({ failure }) => [
    mapFailureToText({ table: RUNNER_OUTPUT_FAULT_FIELDS, wording: { failure: failure.detail } }),
  ],
};

export const mapRunnerFailureToFields = (request: {
  readonly failure: RunnerFailure;
}): readonly string[] => [
  request.failure.kind,
  ...mapFailureToFields({ table: RUNNER_FAILURE_FIELDS, wording: request }),
];

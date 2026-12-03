import type { SymptomUnheld } from "../../../domain/language-layer/rule-content.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type {
  RunnerFailure,
  UnavailablePeer,
  UnavailablePeers,
} from "../../../domain/runner/runner-failure.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import { NOT_INSTALLED } from "../../engines/protocol/toolchain/toolchain-requirement.ts";
import { symptomUnheldText } from "../symptoms/symptom-lines.ts";

const escapedLineBreaks = (request: { readonly text: string }): string =>
  request.text.replaceAll("\n", "\\n").replaceAll("\r", "\\r");

const JUDGEMENT_CLAUSE_LISTED_REPAIR =
  "a judgement clause is enforced by review and is left out of clauses, adopted or not; remove it";

const CONFIG_ROOT_REPAIR = `an eslintConfigRoots entry is a folder git tracks files under outside every excluded path, spelled exactly as git spells it; fix or remove it in ${SETTINGS_FILE_NAME}`;

const SELECTION_ABSENT_REPAIR =
  "holds no disciplines.json; give the folder that holds it, usually the repository root";

const WHY_CHAINS_REQUIRED_REPAIR = `${TOOL_IDENTITY.command} record-debt writes records that give only a reason, and this file requires a whyChain on every record; set "fileExceptionWhyChains": "optional" in it to accept them`;

const BOTH_LAYOUTS_REPAIR = `${TOOL_IDENTITY.name} reads exception records from one layout; keep each record in one of them and remove the other`;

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

const mapRunnerFailureToFields = (request: {
  readonly failure: RunnerFailure;
}): readonly string[] => {
  switch (request.failure.kind) {
    case "piece-invalid":
      return [request.failure.kind, request.failure.pieceRoot, request.failure.detail];
    case "file-unreadable":
    case "file-unparseable":
      return [request.failure.kind, request.failure.file, request.failure.detail];
    case "toolchain-unavailable":
      return [
        request.failure.kind,
        `${request.failure.peers.map((peer) => unavailablePeerText({ peer })).join("; ")}: ${unavailablePeersRepair({ peers: request.failure.peers })}`,
      ];
    case "toolchain-shadowed":
      return [
        request.failure.kind,
        request.failure.packageName,
        `resolved from ${request.failure.location} inside the core install ${request.failure.installRoot}: delete ${request.failure.installRoot}/node_modules, then reinstall the package with the repository's package manager, so the repository's own copy is used`,
      ];
    case "tool-failed":
    case "plugin-conflict":
    case "team-config-unloadable":
    case "runner-invalid-output":
      return [request.failure.kind, request.failure.detail];
  }
};

type ToolFailure = Extract<
  LoadFailure,
  {
    readonly kind:
      | "arguments-invalid"
      | "git-failed"
      | "unexpected-error"
      | "selection-absent"
      | "install-root-unresolvable"
      | "file-unreadable"
      | "file-malformed"
      | "file-unwritable"
      | "records-unsplittable"
      | "records-in-both-layouts"
      | "why-chains-required"
      | "unsupported-version"
      | "rule-set-invalid"
      | "rule-set-not-upgraded"
      | "rule-set-half-upgraded";
  }
>;

type SelectionFailure = Extract<
  LoadFailure,
  {
    readonly kind:
      | "reserved-rule-set-name"
      | "unknown-rule-set"
      | "rule-set-name-collision"
      | "rule-sets-share-a-check"
      | "duplicate-clause"
      | "unknown-discipline"
      | "unknown-clause"
      | "judgement-clause-selected"
      | "judgement-clause-listed"
      | "config-root-untracked";
  }
>;

type EngineFailure = Extract<
  LoadFailure,
  {
    readonly kind:
      | "mechanism-not-allowed"
      | "piece-missing"
      | "runner-missing"
      | "runner-invalid"
      | "runner-failed";
  }
>;

const mapToolFailureToFields = (request: { readonly failure: ToolFailure }): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "arguments-invalid":
    case "git-failed":
    case "unexpected-error":
      return [failure.detail];
    case "selection-absent":
      return [failure.repo, SELECTION_ABSENT_REPAIR];
    case "install-root-unresolvable":
      return [failure.url, failure.detail];
    case "file-unreadable":
    case "file-malformed":
    case "file-unwritable":
    case "records-unsplittable":
    case "rule-set-invalid":
      return [failure.path, failure.detail];
    case "rule-set-not-upgraded":
      return [failure.path];
    case "rule-set-half-upgraded":
      return [failure.path, ...failure.files];
    case "records-in-both-layouts":
      return [failure.path, `${failure.folder}:`, BOTH_LAYOUTS_REPAIR];
    case "why-chains-required":
      return [`${failure.path}:`, WHY_CHAINS_REQUIRED_REPAIR];
    case "unsupported-version":
      return [failure.path, String(JSON.stringify(failure.found))];
  }
};

const mapSelectionFailureToFields = (request: {
  readonly failure: SelectionFailure;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "reserved-rule-set-name":
    case "unknown-rule-set":
      return [failure.name];
    case "duplicate-clause":
      return [failure.address, failure.prefixedAddress];
    case "rule-set-name-collision":
      return [failure.name, failure.other];
    case "rule-sets-share-a-check":
      return [failure.check, ...failure.ruleSets];
    case "unknown-discipline":
    case "unknown-clause":
    case "judgement-clause-selected":
      return [failure.address];
    case "judgement-clause-listed":
      return [`${failure.address}:`, JUDGEMENT_CLAUSE_LISTED_REPAIR];
    case "config-root-untracked":
      return [`${failure.root}:`, CONFIG_ROOT_REPAIR];
  }
};

const mapEngineFailureToFields = (request: {
  readonly failure: EngineFailure;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "mechanism-not-allowed":
    case "piece-missing":
      return [failure.address, failure.mechanism];
    case "runner-missing":
      return [failure.mechanism];
    case "runner-invalid":
      return [failure.mechanism, failure.detail];
    case "runner-failed":
      return [failure.mechanism, ...mapRunnerFailureToFields({ failure: failure.failure })];
  }
};

const mapLoadFailureToFields = (request: { readonly failure: LoadFailure }): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "arguments-invalid":
    case "git-failed":
    case "unexpected-error":
    case "selection-absent":
    case "install-root-unresolvable":
    case "file-unreadable":
    case "file-malformed":
    case "file-unwritable":
    case "records-unsplittable":
    case "records-in-both-layouts":
    case "why-chains-required":
    case "unsupported-version":
    case "rule-set-invalid":
    case "rule-set-not-upgraded":
    case "rule-set-half-upgraded":
      return mapToolFailureToFields({ failure });
    case "reserved-rule-set-name":
    case "unknown-rule-set":
    case "rule-set-name-collision":
    case "rule-sets-share-a-check":
    case "duplicate-clause":
    case "unknown-discipline":
    case "unknown-clause":
    case "judgement-clause-selected":
    case "judgement-clause-listed":
    case "config-root-untracked":
      return mapSelectionFailureToFields({ failure });
    case "mechanism-not-allowed":
    case "piece-missing":
    case "runner-missing":
    case "runner-invalid":
    case "runner-failed":
      return mapEngineFailureToFields({ failure });
  }
};

export const loadFailureDetail = (request: {
  readonly failure: LoadFailure | SymptomUnheld;
}): string => {
  const { failure } = request;
  if (failure.kind === "symptom-unheld") return symptomUnheldText({ failure });
  return [failure.kind, ...mapLoadFailureToFields({ failure })]
    .map((text) => escapedLineBreaks({ text }))
    .join(" ");
};

export const loadFailureText = (request: { readonly failure: LoadFailure }): string =>
  `load failure: ${loadFailureDetail(request)}\n`;

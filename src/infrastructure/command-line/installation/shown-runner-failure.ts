import type { PieceFault } from "../../../domain/runner/piece-fault.ts";
import type { RunnerFailure, RunnerFailures } from "../../../domain/runner/runner-failure-types.ts";
import type { RunnerModuleFault } from "../../../domain/runner/runner-module-fault.ts";
import type { RunnerOutputFault } from "../../../domain/runner/runner-output-fault.ts";
import type { TeamConfigFault } from "../../../domain/runner/team-config-fault.ts";
import type { ToolFault } from "../../../domain/runner/tool-fault.ts";
import { mapPathToShown, mapTargetToShown, type ShownRequest } from "./shown-path.ts";

const mapPieceFaultToShown = (
  request: ShownRequest & { readonly fault: PieceFault },
): PieceFault => {
  const { fault } = request;
  switch (fault.kind) {
    case "plugin-unloadable":
    case "plugin-invalid":
    case "piece-module-unloadable":
      return mapPathToShown({ ...request, failure: fault });
    case "piece-declaration-refused":
    case "implementation-missing":
    case "implementation-held-elsewhere":
    case "team-module-shared":
    case "piece-text":
    case "parser-text":
    case "unconverted":
    case "setting-declaration-refused":
    case "settings-refused":
    case "namespace-not-owned":
    case "namespace-held-by-hone":
    case "namespace-reserved":
    case "check-on-another-engine":
    case "oxlint-naming-options-typed":
    case "oxlint-plugin-on-team-check":
    case "oxlint-rule-reads-no-types":
    case "root-not-absolute":
    case "on-another-root":
    case "rule-selected-twice":
    case "piece-rule-missing":
    case "rule-missing":
    case "source-unread":
    case "rule-needs-types":
    case "walker-answer-refused":
    case "typed-answer-without-types":
    case "untyped-answer-with-types":
    case "hit-outside-bindings":
      return fault;
  }
};

const mapImportingDirectoryToShown = <Fault extends { readonly importingDirectory: string }>(
  request: ShownRequest & { readonly fault: Fault },
): Fault => ({
  ...request.fault,
  importingDirectory: mapTargetToShown({ ...request, target: request.fault.importingDirectory }),
});

const mapManifestToShown = <Fault extends { readonly manifest: string }>(
  request: ShownRequest & { readonly fault: Fault },
): Fault => ({
  ...request.fault,
  manifest: mapTargetToShown({ ...request, target: request.fault.manifest }),
});

type ToolFaultShown = {
  readonly [Kind in ToolFault["kind"]]: (
    request: ShownRequest & { readonly fault: Extract<ToolFault, { readonly kind: Kind }> },
  ) => ToolFault;
};

const TOOL_FAULT_SHOWN: ToolFaultShown = {
  "piece-unreadable": (request) => ({
    ...request.fault,
    pieceFile: mapTargetToShown({ ...request, target: request.fault.pieceFile }),
  }),
  "piece-unbuilt": (request) => ({
    ...request.fault,
    pieceFile: mapTargetToShown({ ...request, target: request.fault.pieceFile }),
    fault: mapPieceFaultToShown({ ...request, fault: request.fault.fault }),
  }),
  "namespace-plugin-unbuilt": (request) => ({
    ...request.fault,
    fault: mapPieceFaultToShown({ ...request, fault: request.fault.fault }),
  }),
  "hone-plugin-unimportable": (request) => mapImportingDirectoryToShown(request),
  "namespace-plugin-unimportable": (request) => mapImportingDirectoryToShown(request),
  "reused-rules-unimportable": (request) => mapImportingDirectoryToShown(request),
  "plugin-source-unimportable": (request) => mapImportingDirectoryToShown(request),
  "install-manifest-unreadable": (request) => mapManifestToShown(request),
  "install-manifest-unparseable": (request) => mapManifestToShown(request),
  "install-manifest-unnamed": (request) => mapManifestToShown(request),
  unconverted: ({ fault }) => fault,
  "parser-text": ({ fault }) => fault,
  "check-rule-missing": ({ fault }) => fault,
  "eslint-major-unsupported": ({ fault }) => fault,
  "suppressions-unparseable": ({ fault }) => fault,
  "suppressions-refused": ({ fault }) => fault,
  "suppression-outside-repository": ({ fault }) => fault,
  "package-manifest-unparseable": ({ fault }) => fault,
  "package-manifest-refused": ({ fault }) => fault,
  "suppressions-location-outside-repository": ({ fault }) => fault,
  "projection-unread": ({ fault }) => fault,
  "projection-unwritten": ({ fault }) => fault,
  "projection-unremoved": ({ fault }) => fault,
  "working-directory-unusable": ({ fault }) => fault,
  "install-root-unresolvable": ({ fault }) => fault,
  "version-one-plugin-missing": ({ fault }) => fault,
  "rule-enabled-twice": ({ fault }) => fault,
  "rule-without-check": ({ fault }) => fault,
  "check-not-on-eslint": ({ fault }) => fault,
  "linted-outside-repository": ({ fault }) => fault,
  "inline-config-unreadable": ({ fault }) => fault,
  "case-inline-config-unreadable": ({ fault }) => fault,
  "oxlint-config-not-tracked": ({ fault }) => fault,
  "oxlint-configs-share-folder": ({ fault }) => fault,
  "oxlint-scope-outside-repository": ({ fault }) => fault,
  "oxlint-run-failed": ({ fault }) => fault,
  "oxlint-silent-exit": ({ fault }) => fault,
  "oxlint-output-empty": ({ fault }) => fault,
  "oxlint-output-refused": ({ fault }) => fault,
  "oxlint-message-unplaced": ({ fault }) => fault,
  "oxlint-directive-unknown": ({ fault }) => fault,
  "oxlint-finding-unrequested": ({ fault }) => fault,
  "oxlint-disable-unrequested": ({ fault }) => fault,
  "oxlint-request-unmeasured": ({ fault }) => fault,
  "oxlint-listed-files-unlinted": ({ fault }) => fault,
  "oxlint-selected-rules-unmeasured": ({ fault }) => fault,
  "oxlint-typed-rules-unmeasured": ({ fault }) => fault,
  "oxlint-tsconfigs-unread": ({ fault }) => fault,
  "oxlint-workspace-file-unwritten": ({ fault }) => fault,
  "oxlint-workspace-folder-uncreated": ({ fault }) => fault,
  "temporary-directory-failed": ({ fault }) => fault,
  "file-outside-program": ({ fault }) => fault,
};

const mapToolFaultToShown = <Kind extends ToolFault["kind"]>(
  request: ShownRequest & {
    readonly fault: Extract<ToolFault, { readonly kind: Kind }> & { readonly kind: Kind };
  },
): ToolFault => {
  const mapKindToShown: ToolFaultShown[Kind] = TOOL_FAULT_SHOWN[request.fault.kind];
  return mapKindToShown(request);
};

export const mapModuleFaultToShown = (
  request: ShownRequest & { readonly fault: RunnerModuleFault },
): RunnerModuleFault => {
  const { fault } = request;
  switch (fault.kind) {
    case "module-unloadable":
      return mapPathToShown({ ...request, failure: fault });
    case "module-refused":
      return fault;
  }
};

const mapTeamConfigFaultToShown = (
  request: ShownRequest & { readonly fault: TeamConfigFault },
): TeamConfigFault => {
  const { fault } = request;
  switch (fault.kind) {
    case "file-config-unloadable":
      return { ...fault, configFile: mapTargetToShown({ ...request, target: fault.configFile }) };
    case "parser-text":
    case "root-config-missing":
    case "file-config-missing":
    case "file-config-unlocated":
    case "folder-config-unloadable":
      return fault;
  }
};

const mapOutputFaultToShown = (
  request: ShownRequest & { readonly fault: RunnerOutputFault },
): RunnerOutputFault => {
  const { fault } = request;
  switch (fault.kind) {
    case "module-unloadable":
    case "module-refused":
      return mapModuleFaultToShown({ ...request, fault });
    case "call-threw":
    case "output-refused":
    case "case-without-one-verdict":
    case "verdict-on-unknown-case":
    case "pair-not-requested":
    case "exception-not-requested":
    case "options-off-not-requested":
    case "file-config-refused":
    case "case-unlinted":
      return fault;
  }
};

const mapRunnerFailureToShown = (
  request: ShownRequest & { readonly failure: RunnerFailure },
): RunnerFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "piece-invalid":
      return {
        ...failure,
        pieceRoot: mapTargetToShown({ ...request, target: failure.pieceRoot }),
        detail: mapPieceFaultToShown({ ...request, fault: failure.detail }),
      };
    case "setting-undeclared":
    case "setting-kind-undeclared":
    case "setting-kind-unknown":
      return { ...failure, pieceRoot: mapTargetToShown({ ...request, target: failure.pieceRoot }) };
    case "pieces-on-old-entry":
      return {
        ...failure,
        pieceRoots: failure.pieceRoots.map((pieceRoot) =>
          mapTargetToShown({ ...request, target: pieceRoot }),
        ),
      };
    case "pieces-on-old-names":
      return {
        ...failure,
        pieces: failure.pieces.map((piece) => ({
          ...piece,
          pieceRoot: mapTargetToShown({ ...request, target: piece.pieceRoot }),
        })),
      };
    case "toolchain-shadowed":
      return {
        ...failure,
        location: mapTargetToShown({ ...request, target: failure.location }),
        installRoot: mapTargetToShown({ ...request, target: failure.installRoot }),
      };
    case "tool-failed":
      return { ...failure, detail: mapToolFaultToShown({ ...request, fault: failure.detail }) };
    case "team-config-unloadable":
      return {
        ...failure,
        detail: mapTeamConfigFaultToShown({ ...request, fault: failure.detail }),
      };
    case "runner-invalid-output":
      return { ...failure, detail: mapOutputFaultToShown({ ...request, fault: failure.detail }) };
    case "file-unreadable":
    case "file-unparseable":
    case "plugin-conflict":
    case "case-alongside-unsupported":
    case "toolchain-unavailable":
      return failure;
  }
};

export const mapRunnerFailuresToShown = (
  request: ShownRequest & { readonly failures: RunnerFailures },
): RunnerFailures => {
  const [first, ...rest] = request.failures;
  return [
    mapRunnerFailureToShown({ ...request, failure: first }),
    ...rest.map((each) => mapRunnerFailureToShown({ ...request, failure: each })),
  ];
};

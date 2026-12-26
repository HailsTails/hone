import type { CatalogueReadFailure, LoadFailure } from "../../../domain/report/load-failure.ts";
import type {
  CatalogueUnread,
  RunLoadFailure,
  SharedLoadFailure,
} from "../../../domain/report/run-load-failure.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import { mapPathToShown, mapTargetToShown, type ShownRequest } from "./shown-path.ts";
import { mapModuleFaultToShown, mapRunnerFailuresToShown } from "./shown-runner-failure.ts";

type FileFailure =
  | CatalogueReadFailure
  | Extract<LoadFailure, { readonly kind: "file-unwritable" | "rule-set-half-upgraded" }>;

const mapFileFailureToShown = (
  request: ShownRequest & { readonly failure: FileFailure },
): FileFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "rule-set-half-upgraded":
      return {
        ...mapPathToShown({ ...request, failure }),
        files: failure.files.map((file) => mapTargetToShown({ ...request, target: file })),
      };
    case "file-unreadable":
    case "file-malformed":
    case "file-unwritable":
    case "unsupported-version":
    case "rule-set-invalid":
    case "rule-set-not-upgraded":
    case "item-facts-in-page":
      return mapPathToShown({ ...request, failure });
  }
};

export const mapFailureToShown = (
  request: ShownRequest & { readonly failure: LoadFailure },
): LoadFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "file-unreadable":
    case "file-malformed":
    case "file-unwritable":
    case "unsupported-version":
    case "rule-set-invalid":
    case "rule-set-not-upgraded":
    case "rule-set-half-upgraded":
    case "item-facts-in-page":
      return mapFileFailureToShown({ ...request, failure });
    case "why-chains-required":
    case "records-unsplittable":
      return mapPathToShown({ ...request, failure });
    case "records-in-both-layouts":
      return {
        ...failure,
        path: mapTargetToShown({ ...request, target: failure.path }),
        folder: mapTargetToShown({ ...request, target: failure.folder }),
      };
    case "runner-failed":
      return {
        ...failure,
        failures: mapRunnerFailuresToShown({ ...request, failures: failure.failures }),
      };
    case "runner-invalid":
      return { ...failure, fault: mapModuleFaultToShown({ ...request, fault: failure.fault }) };
    case "arguments-invalid":
    case "install-root-unresolvable":
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
    case "rule-sets-share-a-check":
    case "duplicate-clause":
    case "unknown-rule-set":
    case "unknown-discipline":
    case "unknown-clause":
    case "judgement-clause-selected":
    case "judgement-clause-listed":
    case "mechanism-not-allowed":
    case "runner-missing":
    case "piece-missing":
    case "git-failed":
    case "config-root-untracked":
    case "selection-absent":
    case "unexpected-error":
      return failure;
  }
};

const mapCatalogueUnreadToShown = (
  request: ShownRequest & { readonly reason: CatalogueUnread },
): CatalogueUnread => {
  const { reason } = request;
  switch (reason.reason) {
    case "absent":
      return reason;
    case "unreadable":
      return { ...reason, failure: mapPathToShown({ ...request, failure: reason.failure }) };
  }
};

const mapSharedFailureToShown = (
  request: ShownRequest & { readonly failure: SharedLoadFailure },
): SharedLoadFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "file-unreadable":
    case "file-malformed":
    case "file-unwritable":
    case "unsupported-version":
    case "rule-set-invalid":
    case "rule-set-not-upgraded":
    case "rule-set-half-upgraded":
    case "item-facts-in-page":
      return mapFileFailureToShown({ ...request, failure });
    case "catalogue-not-read":
      return {
        ...mapPathToShown({ ...request, failure }),
        reason: mapCatalogueUnreadToShown({ ...request, reason: failure.reason }),
      };
    case "upgrade-needed":
      return mapPathToShown({ ...request, failure });
    case "arguments-invalid":
    case "install-root-unresolvable":
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
    case "rule-sets-share-a-check":
    case "unknown-rule-set":
    case "mechanism-not-allowed":
    case "piece-missing":
    case "git-failed":
    case "config-root-untracked":
    case "unexpected-error":
    case "config-absent":
    case "settings-in-both-versions":
    case "not-ready-yet":
    case "file-unremovable":
    case "projection-stale":
    case "symptom-unheld":
    case "measurement-arguments-refused":
    case "measurement-tree-unparseable":
    case "measurement-tree-refused":
    case "measurement-reply-unparseable":
    case "measurement-reply-refused":
    case "measurement-unfinished":
      return failure;
  }
};

const mapEngineFailureToShown = (
  request: ShownRequest & { readonly failure: EngineFailure },
): EngineFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "engine-failed":
      return {
        ...failure,
        failures: mapRunnerFailuresToShown({ ...request, failures: failure.failures }),
      };
    case "engine-invalid":
      return { ...failure, fault: mapModuleFaultToShown({ ...request, fault: failure.fault }) };
    case "engine-missing":
      return failure;
  }
};

export const mapRunLoadFailureToShown = (
  request: ShownRequest & { readonly failure: RunLoadFailure },
): RunLoadFailure => {
  const { failure } = request;
  switch (failure.context) {
    case "shared":
      return {
        ...failure,
        failure: mapSharedFailureToShown({ ...request, failure: failure.failure }),
      };
    case "engines":
      return {
        ...failure,
        failure: mapEngineFailureToShown({ ...request, failure: failure.failure }),
      };
    case "records":
    case "settings":
    case "change":
      return failure;
  }
};

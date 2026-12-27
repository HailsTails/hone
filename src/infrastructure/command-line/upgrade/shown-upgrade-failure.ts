import {
  isVersionOneLoadFailure,
  type UpgradeLoadFailure,
  type VersionOneLoadFailure,
} from "../../../domain/report/upgrade/version-one-load-failure.ts";
import { mapFailureToShown } from "../installation/shown-failure.ts";
import { mapPathToShown, mapTargetToShown, type ShownRequest } from "../installation/shown-path.ts";
import { mapRunnerFailuresToShown } from "../installation/shown-runner-failure.ts";

const mapVersionOneFailureToShown = (
  request: ShownRequest & { readonly failure: VersionOneLoadFailure },
): VersionOneLoadFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "file-malformed":
    case "rule-set-invalid":
    case "records-unsplittable":
      return mapPathToShown({ ...request, failure });
    case "records-in-both-layouts":
      return {
        ...mapPathToShown({ ...request, failure }),
        folder: mapTargetToShown({ ...request, target: failure.folder }),
      };
    case "runner-failed":
      return {
        ...failure,
        failures: mapRunnerFailuresToShown({ ...request, failures: failure.failures }),
      };
    case "duplicate-clause":
    case "unknown-discipline":
    case "unknown-clause":
    case "judgement-clause-selected":
    case "judgement-clause-listed":
    case "runner-missing":
    case "selection-absent":
    case "mechanism-not-allowed":
    case "piece-missing":
      return failure;
  }
};

export const mapUpgradeLoadFailureToShown = (
  request: ShownRequest & { readonly failure: UpgradeLoadFailure },
): UpgradeLoadFailure => {
  const { failure } = request;
  return isVersionOneLoadFailure(failure)
    ? mapVersionOneFailureToShown({ ...request, failure })
    : mapFailureToShown({ ...request, failure });
};

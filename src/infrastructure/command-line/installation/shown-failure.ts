import type { LoadFailure } from "../../../domain/command-line/load-failure.ts";
import type { ContentFileFailure } from "../../../domain/content-files/content-file-failure.ts";
import type {
  CatalogueFailure,
  CatalogueUnread,
} from "../../../domain/language-layer/catalogue-failure.ts";
import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { VersionOneLoadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import type {
  RuleSetLayoutFailure,
  RuleSetsFailure,
} from "../../../domain/rule-set/rule-sets-failure.ts";
import type { EngineFailure } from "../../../domain/runner/engine-failure.ts";
import type { SettingsFileFailure } from "../../../domain/settings/settings-file-failure.ts";
import type { SettingsRefusal } from "../../../domain/settings/settings-refusal.ts";
import { mapPathToShown, mapTargetToShown, type ShownRequest } from "./shown-path.ts";
import { mapModuleFaultToShown, mapRunnerFailuresToShown } from "./shown-runner-failure.ts";

type FileFailure = ContentFileFailure | RuleSetLayoutFailure;

const mapFileFailureToShown = <Failure extends FileFailure>(
  request: ShownRequest & { readonly failure: Failure },
): Failure => mapPathToShown(request);

const mapRuleSetsFailureToShown = (
  request: ShownRequest & { readonly failure: RuleSetsFailure },
): RuleSetsFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "rule-set-half-upgraded":
      return {
        ...mapPathToShown({ ...request, failure }),
        files: failure.files.map((file) => mapTargetToShown({ ...request, target: file })),
      };
    case "rule-set-invalid":
    case "rule-set-not-upgraded":
      return mapFileFailureToShown({ ...request, failure });
    case "unknown-rule-set":
    case "rule-sets-share-a-check":
      return failure;
  }
};

const mapSettingsFileFailureToShown = (
  request: ShownRequest & { readonly failure: SettingsFileFailure },
): SettingsFileFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "upgrade-needed":
      return mapPathToShown({ ...request, failure });
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
    case "config-absent":
    case "settings-in-both-versions":
      return failure;
  }
};

const mapSettingsRefusalToShown = (
  request: ShownRequest & { readonly failure: SettingsRefusal },
): SettingsRefusal => {
  const { failure } = request;
  switch (failure.kind) {
    case "upgrade-needed":
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
    case "config-absent":
    case "settings-in-both-versions":
      return mapSettingsFileFailureToShown({ ...request, failure });
    case "unknown-check":
    case "review-only-listed":
    case "engine-not-allowed":
    case "duplicate-check":
    case "checks-run-together":
    case "check-settings-refused":
    case "forfeiture-override-refused":
    case "check-settings-differ":
    case "convention-undeclared":
    case "landing-revision-required":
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
      return { ...reason, failure: mapFileFailureToShown({ ...request, failure: reason.failure }) };
  }
};

const mapCatalogueFailureToShown = (
  request: ShownRequest & { readonly failure: CatalogueFailure },
): CatalogueFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "catalogue-not-read":
      return {
        ...mapPathToShown({ ...request, failure }),
        reason: mapCatalogueUnreadToShown({ ...request, reason: failure.reason }),
      };
    case "symptom-unheld":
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
    case "check-missing":
      return failure;
  }
};

const mapVersionOneFailureToShown = (
  request: ShownRequest & { readonly failure: VersionOneLoadFailure },
): VersionOneLoadFailure => {
  const { failure } = request;
  switch (failure.kind) {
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

export const mapFailureToShown = (
  request: ShownRequest & { readonly failure: LoadFailure },
): LoadFailure => {
  const { failure } = request;
  switch (failure.kind) {
    case "file-unreadable":
    case "file-malformed":
    case "file-unwritable":
    case "symptom-catalogue-absent":
    case "unsupported-version":
    case "item-facts-in-page":
      return mapFileFailureToShown({ ...request, failure });
    case "rule-set-invalid":
    case "rule-set-not-upgraded":
    case "rule-set-half-upgraded":
    case "unknown-rule-set":
    case "rule-sets-share-a-check":
      return mapRuleSetsFailureToShown({ ...request, failure });
    case "upgrade-needed":
    case "reserved-rule-set-name":
    case "rule-set-name-collision":
    case "config-absent":
    case "settings-in-both-versions":
      return mapSettingsFileFailureToShown({ ...request, failure });
    case "engine-failed":
    case "engine-invalid":
    case "engine-missing":
    case "check-missing":
      return mapEngineFailureToShown({ ...request, failure });
    case "records-unsplittable":
    case "records-in-both-layouts":
    case "runner-failed":
    case "duplicate-clause":
    case "unknown-discipline":
    case "unknown-clause":
    case "judgement-clause-selected":
    case "judgement-clause-listed":
    case "runner-missing":
    case "selection-absent":
    case "mechanism-not-allowed":
    case "piece-missing":
      return mapVersionOneFailureToShown({ ...request, failure });
    case "arguments-invalid":
    case "install-root-unresolvable":
    case "not-ready-yet":
    case "unexpected-error":
    case "git-failed":
    case "config-root-untracked":
      return failure;
  }
};

export const mapRunLoadFailureToShown = (
  request: ShownRequest & { readonly failure: RunLoadFailure },
): RunLoadFailure => {
  const { failure } = request;
  switch (failure.context) {
    case "files":
      return {
        ...failure,
        failure: mapFileFailureToShown({ ...request, failure: failure.failure }),
      };
    case "rule-sets":
      return {
        ...failure,
        failure: mapRuleSetsFailureToShown({ ...request, failure: failure.failure }),
      };
    case "settings":
      return {
        ...failure,
        failure: mapSettingsRefusalToShown({ ...request, failure: failure.failure }),
      };
    case "catalogue":
      return {
        ...failure,
        failure: mapCatalogueFailureToShown({ ...request, failure: failure.failure }),
      };
    case "engines":
      return {
        ...failure,
        failure: mapEngineFailureToShown({ ...request, failure: failure.failure }),
      };
    case "records":
    case "change":
    case "repository":
    case "command-line":
    case "projection":
    case "measurement":
    case "version-one":
      return failure;
  }
};

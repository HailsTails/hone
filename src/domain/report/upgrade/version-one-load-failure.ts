import type { LoadFailure } from "../../command-line/load-failure.ts";
import type { CatalogueReadFailure } from "../../language-layer/catalogue-failure.ts";
import type { SymptomUnheld } from "../../language-layer/rule-content.ts";
import type { RecordsSplitFault } from "../../records/upgrade/discipline-exceptions/exceptions-file-fault.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { VersionOneRuleSetFault } from "../../rule-set/upgrade/version-one-rule-set-fault.ts";
import type { RunnerFailures } from "../../runner/runner-failure.ts";
import type { VersionOneMalformedDetail } from "./version-one-malformed-detail.ts";

export type VersionOneFileMalformed = {
  readonly kind: "file-malformed";
  readonly path: string;
  readonly detail: VersionOneMalformedDetail;
};

export type VersionOneRuleSetInvalid = {
  readonly kind: "rule-set-invalid";
  readonly path: string;
  readonly fault: VersionOneRuleSetFault;
};

export type VersionOneCatalogueReadFailure = CatalogueReadFailure | VersionOneRuleSetInvalid;

export type RecordsInBothLayouts = {
  readonly kind: "records-in-both-layouts";
  readonly path: string;
  readonly folder: string;
};

export type RecordsUnsplittable = {
  readonly kind: "records-unsplittable";
  readonly path: string;
  readonly fault: RecordsSplitFault;
};

export type DuplicateClause = {
  readonly kind: "duplicate-clause";
  readonly address: string;
  readonly prefixedAddress: string;
};

export type ClauseSelectionFault =
  | { readonly kind: "unknown-discipline"; readonly address: string }
  | { readonly kind: "unknown-clause"; readonly address: string }
  | { readonly kind: "judgement-clause-selected"; readonly address: string }
  | { readonly kind: "judgement-clause-listed"; readonly address: string }
  | { readonly kind: "runner-missing"; readonly mechanism: EngineId }
  | {
      readonly kind: "mechanism-not-allowed";
      readonly address: string;
      readonly mechanism: EngineId;
    }
  | { readonly kind: "piece-missing"; readonly address: string; readonly mechanism: EngineId };

export type SelectionAbsent = { readonly kind: "selection-absent"; readonly repo: string };

export type VersionOneRunnerFailed = {
  readonly kind: "runner-failed";
  readonly mechanism: EngineId;
  readonly failures: RunnerFailures;
};

export type VersionOneRunFault =
  | RecordsInBothLayouts
  | RecordsUnsplittable
  | DuplicateClause
  | ClauseSelectionFault
  | SelectionAbsent
  | VersionOneRunnerFailed;

export type VersionOneLoadFailure =
  | VersionOneFileMalformed
  | VersionOneRuleSetInvalid
  | VersionOneRunFault;

export type UpgradeLoadFailure = LoadFailure | VersionOneLoadFailure;

type VersionOneCause = (
  | VersionOneMalformedDetail
  | VersionOneRuleSetFault
  | VersionOneRunFault
)["kind"];

const VERSION_ONE_CAUSES = {
  "version-one-settings": true,
  "exceptions-file": true,
  "version-two-names": true,
  "version-one-fields-refused": true,
  "clause-cases-refused": true,
  "clause-without-piece": true,
  "clause-without-examples": true,
  "path-not-in-repository": true,
  "piece-module-missing": true,
  "name-without-clause": true,
  "records-in-both-layouts": true,
  "records-unsplittable": true,
  "duplicate-clause": true,
  "unknown-discipline": true,
  "unknown-clause": true,
  "judgement-clause-selected": true,
  "judgement-clause-listed": true,
  "runner-missing": true,
  "selection-absent": true,
  "runner-failed": true,
  "mechanism-not-allowed": true,
  "piece-missing": true,
} as const satisfies Readonly<Record<VersionOneCause, true>>;

type JudgedFailure = UpgradeLoadFailure | SymptomUnheld;

const mapFailureToCause = (failure: JudgedFailure): string => {
  if (failure.kind === "file-malformed") return failure.detail.kind;
  return failure.kind === "rule-set-invalid" ? failure.fault.kind : failure.kind;
};

export const isVersionOneLoadFailure = (failure: JudgedFailure): failure is VersionOneLoadFailure =>
  Object.hasOwn(VERSION_ONE_CAUSES, mapFailureToCause(failure));

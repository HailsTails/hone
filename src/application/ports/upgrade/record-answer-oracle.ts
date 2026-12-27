import type { CheckAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { SymptomUnheld } from "../../../domain/language-layer/rule-content.ts";
import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type {
  CarveOutAnswer,
  LocationAnswer,
} from "../../../domain/records/upgrade/records-mapping.ts";
import type { VersionTwoReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import type {
  ClauseNameRefusals,
  UpgradeRefusals,
} from "../../../domain/records/upgrade/upgrade-refusal.ts";
import type { UpgradeLoadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { CheckChoiceRefusal } from "../../../domain/settings/check-choices.ts";
import type { UpgradeNeeded } from "../../../domain/settings/settings-file-failure.ts";

export type FileCarveOutRecord = Extract<ExceptionRecord, { readonly kind: "file-carve-out" }>;

export type AuthorisedLocationRecord = Extract<
  ExceptionRecord,
  { readonly kind: "authorised-location" }
>;

export type CarveOutAnswered = {
  readonly kind: "file-carve-out";
  readonly record: FileCarveOutRecord;
  readonly answer: CarveOutAnswer;
};

export type ProjectionNotCurrentState =
  | "out-of-date"
  | "missing"
  | "not-applied"
  | "not-included"
  | "unconfigured";

export type LocationAnswered = {
  readonly kind: "authorised-location";
  readonly record: AuthorisedLocationRecord;
  readonly answer: LocationAnswer;
};

export type RecordAnswered = CarveOutAnswered | LocationAnswered;

export type OracleFailure =
  | {
      readonly kind: "version-one-bindings-unread";
      readonly failure: VersionTwoReadFailure | CheckChoiceRefusal | UpgradeNeeded;
    }
  | {
      readonly kind: "check-without-version-one-clause";
      readonly mechanism: EngineId;
      readonly check: CheckAddressText;
    }
  | { readonly kind: "check-without-projected-rule"; readonly check: CheckAddressText }
  | { readonly kind: "version-one-settings-refused"; readonly refusals: UpgradeRefusals }
  | { readonly kind: "version-one-names-refused"; readonly refusals: ClauseNameRefusals }
  | { readonly kind: "version-one-unloaded"; readonly failure: UpgradeLoadFailure | SymptomUnheld }
  | {
      readonly kind: "projection-not-current";
      readonly file: RepoPath;
      readonly state: ProjectionNotCurrentState;
    }
  | {
      readonly kind: "finding-not-attributable";
      readonly clause: string;
      readonly file: RepoPath;
      readonly check: string | undefined;
    }
  | { readonly kind: "record-doubly-held"; readonly clause: string; readonly file: RepoPath };

export type RecordAnswerOracle = {
  readonly answer: (request: {
    readonly records: readonly ExceptionRecord[];
  }) => Promise<Result<readonly RecordAnswered[], OracleFailure>>;
};

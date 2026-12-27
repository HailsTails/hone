import type { ExceptionRecord } from "../../../domain/records/upgrade/discipline-exceptions/exception-record.ts";
import type {
  Finding,
  GovernedRun,
} from "../../../domain/records/upgrade/version-one-observation-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { OracleFailure } from "./record-answer-oracle.ts";

export type EngineFindings = {
  readonly findings: readonly Finding[];
  readonly runs: readonly GovernedRun[];
};

export type EnginePassFailure = Extract<
  OracleFailure,
  {
    readonly kind:
      | "version-one-bindings-unread"
      | "check-without-version-one-clause"
      | "check-without-projected-rule"
      | "version-one-settings-refused"
      | "version-one-names-refused"
      | "version-one-unloaded"
      | "projection-not-current";
  }
>;

export type EnginePass = {
  readonly findingsFor: (request: {
    readonly records: readonly ExceptionRecord[];
  }) => Promise<Result<EngineFindings, EnginePassFailure>>;
};

import type { Finding, GovernedRun } from "../../../domain/finding/governance.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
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
      | "tool-catalogue-missing"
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

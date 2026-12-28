import type {
  CheckEngines,
  HeldCheck,
  RuleContent,
} from "../../../domain/language-layer/rule-content.ts";
import type { Check, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { RunReport } from "../../../domain/report/run-report.ts";
import type { CheckReport } from "../../../domain/report/upgrade/check-report.ts";
import type {
  ExceptionRecordsReadFailure,
  SelectedTreeFailure,
} from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ShownPathOf } from "../installation/shown-path-of.ts";
import type { EnginePassFailure } from "./engine-pass.ts";

export type ProofRunFailure =
  | { readonly kind: "run-failed"; readonly detail: string }
  | {
      readonly kind: "load-failed";
      readonly failure: SelectedTreeFailure | ExceptionRecordsReadFailure;
    }
  | { readonly kind: "run-load-failed"; readonly failure: RunLoadFailure }
  | { readonly kind: "pass-failed"; readonly failure: EnginePassFailure };

export type VersionOneProofFailure = Extract<
  ProofRunFailure,
  { readonly kind: "load-failed" | "pass-failed" }
>;

export type ProofWritten = { readonly written: readonly RepoPath[] };

export type ProofCheck = { readonly report: RunReport; readonly failing: readonly string[] };

export type ProofRuns = {
  readonly versionOne: () => Promise<Result<CheckReport, ProofRunFailure>>;
  readonly versionTwo: (request: ProofWritten) => Promise<Result<ProofCheck, ProofRunFailure>>;
};

export type CheckReportPointers = {
  readonly showPage: ShownPathOf;
  readonly pruneCommand: string;
  readonly projectCommand: string;
};

export type ProofRunSources = {
  readonly versionOne: () => Promise<Result<CheckReport, VersionOneProofFailure>>;
  readonly versionTwo: (request: ProofWritten) => Promise<
    Result<
      {
        readonly report: RunReport;
        readonly content: RuleContent<keyof Symptom, Check>;
        readonly engines: CheckEngines<HeldCheck>;
      },
      RunLoadFailure
    >
  >;
  readonly pointers: CheckReportPointers;
};

export type ProofRunsOf = (sources: ProofRunSources) => ProofRuns;

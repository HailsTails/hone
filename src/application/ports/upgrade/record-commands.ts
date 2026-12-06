import type { PruneOutcome } from "../../../domain/records/debt/prune-outcome.ts";
import type { RecordedDebtEffects } from "../../../domain/records/debt/recorded-debt-effects.ts";
import type { PlacedRecord } from "../../../domain/records/hone-records/hone-record.ts";
import type { RunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { RunUnmeasured } from "../../../domain/report/run-report.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { SettingsFileName } from "../../../domain/settings/settings-file-name-types.ts";

export type RecordCommandName = "project" | "remove-carried" | "record-debt" | "prune-debt";

export type ChangedFile = { readonly file: RepoPath | SettingsFileName; readonly text: string };

export type RecordCommandChanges = {
  readonly write: readonly ChangedFile[];
  readonly remove: readonly RepoPath[];
};

export type CommandRunFailure =
  | { readonly kind: "run-failed"; readonly failure: RunLoadFailure }
  | { readonly kind: "run-unmeasured"; readonly unmeasured: readonly RunUnmeasured[] };

export type RecordCommandDone<Done> = {
  readonly changes: RecordCommandChanges;
  readonly done: Done;
};

export type WrittenFiles = { readonly written: readonly (RepoPath | SettingsFileName)[] };

type RecordCommand<Done> = (request: WrittenFiles) => Promise<Result<Done, CommandRunFailure>>;

export type RecordCommands = {
  readonly project: RecordCommand<RecordCommandChanges>;
  readonly removeCarried: RecordCommand<RecordCommandDone<readonly PlacedRecord[]>>;
  readonly recordDebt: RecordCommand<RecordCommandDone<RecordedDebtEffects>>;
  readonly pruneDebt: RecordCommand<RecordCommandDone<PruneOutcome>>;
};

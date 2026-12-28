import type { UnansweringRecord } from "../../../domain/records/answering/answering.ts";
import type { DebtOutcome } from "../../../domain/records/debt/debt-effects.ts";
import type { PrunableDebt } from "../../../domain/records/debt/prunable-debt.ts";
import type { RecountedDebt } from "../../../domain/records/debt/recounted-debt.ts";
import type { PlacedRecord } from "../../../domain/records/hone-records/hone-record.ts";
import type { RecordLine } from "../../../domain/records/upgrade/records-mapping.ts";
import type { UpgradeDrop } from "../../../domain/records/upgrade/upgrade-refusal.ts";
import type { UpgradeReadFailure } from "../../../domain/report/upgrade/upgrade-read-failure.ts";
import type { VersionOneProjectionFailure } from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import type { MisnamedRuleId } from "../../../domain/runner/checks-run-report.ts";
import type { PlanRefusal } from "./plan-refusal.ts";
import type { ProofRunFailure } from "./proof-runs.ts";
import type { OracleFailure } from "./record-answer-oracle.ts";
import type { CommandRunFailure, RecordCommandName } from "./record-commands.ts";

export type ProofWrite =
  | { readonly kind: "directory-created"; readonly path: AbsolutePath }
  | { readonly kind: "file-created"; readonly path: AbsolutePath }
  | { readonly kind: "file-replaced"; readonly path: AbsolutePath; readonly original: string }
  | { readonly kind: "file-removed"; readonly path: AbsolutePath; readonly original: string }
  | { readonly kind: "broken-link-removed"; readonly path: AbsolutePath };

export type ProofWriteFailure =
  | { readonly kind: "path-already-exists"; readonly path: AbsolutePath }
  | {
      readonly kind: "replaced-file-unreadable";
      readonly path: AbsolutePath;
      readonly detail: string;
    }
  | {
      readonly kind: "removed-file-unreadable";
      readonly path: AbsolutePath;
      readonly detail: string;
    }
  | { readonly kind: "directory-uncreatable"; readonly path: AbsolutePath; readonly detail: string }
  | { readonly kind: "unwritable"; readonly path: AbsolutePath; readonly detail: string }
  | { readonly kind: "unremovable"; readonly path: AbsolutePath; readonly detail: string };

export type UnrestoredDetail =
  | { readonly kind: "undo-failed"; readonly detail: string }
  | { readonly kind: "path-exists" }
  | { readonly kind: "text-alone-restored" }
  | { readonly kind: "link-lost" };

export type Unrestored = {
  readonly written: ProofWrite["kind"];
  readonly path: AbsolutePath;
  readonly detail: UnrestoredDetail;
};

export type ProofWriteRefusal = {
  readonly failure: ProofWriteFailure;
  readonly unrestored: readonly Unrestored[];
};

export type Removed = {
  readonly files: readonly AbsolutePath[];
  readonly folders: readonly AbsolutePath[];
};

export type OutsideRoot = {
  readonly kind: "records-file-outside-root";
  readonly path: AbsolutePath;
  readonly root: AbsolutePath;
};

export type RemovalFailure =
  | OutsideRoot
  | {
      readonly kind: "unremovable";
      readonly path: AbsolutePath;
      readonly detail: string;
      readonly removed: Removed;
    };

export type RecordCommandsDone = {
  readonly removedCarried: readonly PlacedRecord[];
  readonly recordedDebt: readonly DebtOutcome[];
  readonly prunedDebt: readonly PrunableDebt[];
  readonly prunedRecords: readonly UnansweringRecord[];
  readonly recountedDebt: readonly RecountedDebt[];
  readonly prunedExcludes: readonly RepoPath[];
  readonly projected: readonly RepoPath[];
};

export type AfterWriting = {
  readonly written: readonly RepoPath[];
  readonly replaced: readonly RepoPath[];
  readonly records: readonly RecordLine[];
  readonly drops: readonly UpgradeDrop[];
  readonly commandsDone: RecordCommandsDone;
};

export type ProofCarriedOver = AfterWriting & { readonly removed: Removed };

export type ProofRefusalBeforeRemoval = (
  | { readonly kind: "oracle-failed"; readonly failure: OracleFailure }
  | { readonly kind: "plan-refused"; readonly refusal: PlanRefusal }
  | { readonly kind: "version-one-run-failed"; readonly failure: ProofRunFailure }
  | { readonly kind: "version-one-uncovered"; readonly clauses: readonly ClauseAddress[] }
  | { readonly kind: "version-one-project-failed"; readonly failure: VersionOneProjectionFailure }
  | { readonly kind: "unplaceable-path"; readonly file: RepoPath }
  | {
      readonly kind: "version-one-imports-unmapped";
      readonly file: RepoPath;
      readonly failure: VersionOneProjectionFailure;
    }
  | {
      readonly kind: "dropped-namespace-named";
      readonly projection: RepoPath;
      readonly namespace: string;
      readonly file: RepoPath;
    }
  | { readonly kind: "removal-refused"; readonly failure: OutsideRoot }
  | { readonly kind: "write-refused"; readonly failure: ProofWriteFailure }
  | {
      readonly kind: "team-layout-unreadable";
      readonly namesFiles: readonly RepoPath[];
      readonly failure: UpgradeReadFailure;
    }
  | { readonly kind: "version-two-run-failed"; readonly failure: ProofRunFailure }
  | { readonly kind: "directives-name-no-check"; readonly directives: readonly MisnamedRuleId[] }
  | {
      readonly kind: "record-command-failed";
      readonly command: RecordCommandName;
      readonly failure: CommandRunFailure;
    }
  | { readonly kind: "check-failed"; readonly failing: readonly string[] }
) & {
  readonly unrestored: readonly Unrestored[];
};

export type ProofRefusal =
  | ProofRefusalBeforeRemoval
  | ({
      readonly kind: "removal-failed";
      readonly failure: RemovalFailure;
      readonly remaining: readonly AbsolutePath[];
    } & AfterWriting);

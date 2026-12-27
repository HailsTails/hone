import type {
  ExceptionRecord,
  InvalidRecord,
} from "../../records/upgrade/discipline-exceptions/exception-record.ts";
import type {
  DoublyHeld,
  ExemptedFinding,
} from "../../records/upgrade/discipline-exceptions/governance.ts";
import type {
  AttributedNativeException,
  Finding,
} from "../../records/upgrade/version-one-observation-types.ts";
import type { RecordsBaseAvailability } from "../../repository/records-base-availability.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";
import type { ClauseEditionReading } from "../../settings/upgrade/selection/selection.ts";

export type Unmeasured = {
  readonly kind: "forfeiture-unmeasured" | "import-unmeasured" | "legacy-chain-unmeasured";
  readonly base: RecordsBaseAvailability;
};

export type PartialAssessment = {
  readonly concern: "forfeiture";
  readonly assessedBy: "elsewhere";
  readonly fileCarveOuts: number;
};

export type CheckReport = {
  readonly excluded: readonly RepoPath[];
  readonly notAdopted: readonly ClauseAddress[];
  readonly notRun: readonly ClauseAddress[];
  readonly editions: readonly ClauseEditionReading[];
  readonly findings: readonly Finding[];
  readonly exempted: readonly ExemptedFinding[];
  readonly uncovered: readonly ClauseAddress[];
  readonly stale: readonly ExceptionRecord[];
  readonly forfeited: readonly ExceptionRecord[];
  readonly unrecorded: readonly AttributedNativeException[];
  readonly doublyHeld: readonly DoublyHeld[];
  readonly invalidRecords: readonly InvalidRecord[];
  readonly unmeasured: readonly Unmeasured[];
  readonly assessment: readonly PartialAssessment[];
};

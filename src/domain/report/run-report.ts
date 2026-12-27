import type { AttributedCheckException, CheckFinding } from "../finding/governance.ts";
import type { CheckAddress, Engine, SymptomAddress } from "../language-layer/symptom-catalogue.ts";
import type {
  AnsweredFinding,
  ForfeitureJudgement,
  HeldException,
  LackingBinding,
  PaidDebt,
  StaleRecord,
  UnjudgedRecord,
} from "../records/answering/answering.ts";
import type { DebtCount } from "../records/answering/debt-counts.ts";
import type { FindingCounts } from "../records/answering/finding-counts.ts";
import type { EditionedUnreportedBinding } from "../records/answering/unreported-editions.ts";
import type {
  CarriedListing,
  PlacedRecord,
  CountNote,
  RecordNote,
  RefusedRecord,
} from "../records/hone-records/hone-record.ts";
import type { RecordsUnmeasured } from "../records/measurement/records-unmeasured.ts";
import type { BaseRevisionAvailability } from "../repository/base-revision-availability.ts";
import type { GitFailure } from "../repository/git-failure.ts";
import type { ListedEntry } from "../repository/listed-entry.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { SetAsideFolder } from "../repository/set-aside-folder.ts";
import type { BaseJudgement } from "../repository/touched-set.ts";
import type { Edition } from "../rule-set/edition-types.ts";
import type {
  ChecksSliceProblem,
  BoundFilesWithoutTypes,
  MisnamedRuleId,
} from "../runner/checks-run-report.ts";
import type { NotIncludedCause } from "../runner/projection-cause.ts";
import type { ForfeitureAssessment, OverrideForfeiture } from "../settings/assessment.ts";
import type { SettingsNote } from "../settings/settings-note.ts";

export type CheckEdition = {
  readonly check: CheckAddress;
  readonly engine: Engine;
  readonly edition: Edition;
  readonly latest: Edition;
};

export type OverrideStanding =
  | { readonly standing: "applied" }
  | { readonly standing: "replaced"; readonly by: ForfeitureAssessment }
  | { readonly standing: Exclude<BaseJudgement, "in-this-run"> };

export type CheckForfeiture = {
  readonly check: CheckAddress;
  readonly forfeiture: OverrideForfeiture;
} & OverrideStanding;

export type EngineNotRun =
  | {
      readonly kind: "engine-not-run";
      readonly engine: Engine;
      readonly projection: "missing";
      readonly file: RepoPath;
    }
  | {
      readonly kind: "engine-not-run";
      readonly engine: Engine;
      readonly projection: "not-included";
      readonly file: RepoPath;
      readonly cause: NotIncludedCause;
    }
  | {
      readonly kind: "engine-not-run";
      readonly engine: Engine;
      readonly projection: "measured-nothing";
    };

export type MissingProjection = Extract<EngineNotRun, { readonly projection: "missing" }>;

export type TypesNotRead = BoundFilesWithoutTypes & {
  readonly kind: "types-not-read";
  readonly engine: Engine;
};

export type VendoredChangesUnmeasured = {
  readonly kind: "vendored-changes-unmeasured";
  readonly base: Exclude<BaseRevisionAvailability, { readonly state: "not-given" }>;
};

export type RunUnmeasured =
  | RecordsUnmeasured
  | VendoredChangesUnmeasured
  | EngineNotRun
  | TypesNotRead;

export type RunProjectionProblem =
  | {
      readonly scope: "projection";
      readonly engine: Engine;
      readonly state: "out-of-date";
      readonly file: RepoPath;
    }
  | {
      readonly scope: "file";
      readonly engine: Engine;
      readonly state: "left-over";
      readonly file: RepoPath;
    }
  | Readonly<ChecksSliceProblem & { scope: "slice"; engine: Engine }>;

export type ForfeitureElsewhere = {
  readonly concern: "forfeiture";
  readonly assessedBy: "elsewhere";
  readonly debts: number;
};

export type CarriedStandingElsewhere = {
  readonly concern: "carried-standing";
  readonly assessedBy: "elsewhere";
  readonly carried: number;
};

export type TypedChecksElsewhere = {
  readonly concern: "typed-checks";
  readonly assessedBy: "elsewhere";
  readonly checks: readonly CheckAddress[];
};

export type VendoredChangesElsewhere = {
  readonly concern: "vendored-changes";
  readonly assessedBy: "elsewhere";
  readonly checks: readonly CheckAddress[];
};

export type AssessmentLeftElsewhere =
  | ForfeitureElsewhere
  | CarriedStandingElsewhere
  | TypedChecksElsewhere
  | VendoredChangesElsewhere;

export type ForfeitureAtLaterChange = {
  readonly concern: "forfeiture";
  readonly assessedBy: "later-change";
  readonly debts: number;
};

export type RunAssessment = AssessmentLeftElsewhere | ForfeitureAtLaterChange;

export type StaleEntry =
  | { readonly kind: "record"; readonly record: StaleRecord }
  | { readonly kind: "exclude"; readonly exclude: RepoPath }
  | { readonly kind: "lacking-binding"; readonly lacking: LackingBinding }
  | { readonly kind: "unreported-binding"; readonly unreported: EditionedUnreportedBinding };

export type FileNotInGit =
  | ListedEntry
  | { readonly kind: "unlisted"; readonly failure: GitFailure };

export type RunReportSections = {
  readonly excluded: readonly RepoPath[];
  readonly fixtures: readonly SetAsideFolder[];
  readonly vendored: readonly SetAsideFolder[];
  readonly "nested-repositories": readonly RepoPath[];
  readonly "not-in-git": readonly FileNotInGit[];
  readonly "not-adopted": readonly CheckAddress[];
  readonly "not-run": readonly CheckAddress[];
  readonly editions: readonly CheckEdition[];
  readonly forfeitures: readonly CheckForfeiture[];
  readonly findings: readonly CheckFinding[];
  readonly answered: readonly AnsweredFinding[];
  readonly held: readonly HeldException[];
  readonly available: readonly CheckAddress[];
  readonly stale: readonly StaleEntry[];
  readonly unjudged: readonly UnjudgedRecord[];
  readonly forfeited: readonly PlacedRecord[];
  readonly unrecorded: readonly AttributedCheckException[];
  readonly misnamed: readonly MisnamedRuleId[];
  readonly paid: readonly PaidDebt[];
  readonly refused: readonly RefusedRecord[];
  readonly unmeasured: readonly RunUnmeasured[];
  readonly "projection-problems": readonly RunProjectionProblem[];
  readonly assessment: readonly RunAssessment[];
  readonly "settings-notes": readonly SettingsNote[];
  readonly "record-notes": readonly (RecordNote | CountNote)[];
  readonly carried: readonly CarriedListing[];
  readonly symptoms: readonly SymptomAddress[];
};

export type RunReport = RunReportSections &
  ForfeitureJudgement & {
    readonly debtCounts: readonly DebtCount[];
    readonly debtFindingCounts: FindingCounts;
  };

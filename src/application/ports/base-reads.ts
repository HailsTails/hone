import type { HoneRecordsFailure } from "../../domain/records/hone-records/hone-records-failure.ts";
import type { BaseRevisionAvailability } from "../../domain/repository/base-revision-availability.ts";
import type { ChangedFiles } from "../../domain/repository/changed-files.ts";
import type { Commit } from "../../domain/repository/commit-types.ts";
import type { RenamedSinceBase } from "../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { TouchedSet } from "../../domain/repository/touched-set.ts";
import type { VendoredChanges } from "../../domain/repository/vendored-changes.ts";
import type { Result } from "../../domain/result.ts";
import type { LandingEscape } from "../../domain/runner/landing-escape.ts";
import type { VendoredFolder } from "../../domain/settings/vendored.ts";
import type { LandingDirectivesRequest } from "./engine/landing-directives-port.ts";
import type { RecordsSource } from "./records/records-source.ts";
import type { RecordsAtBase } from "./records/written-records.ts";

export type UnmeasuredSinceBase = {
  readonly measured: "no";
  readonly base: BaseRevisionAvailability;
};

export type ChangesSinceBase =
  | {
      readonly measured: "yes";
      readonly paths: ReadonlySet<RepoPath>;
      readonly landingRevision: Commit;
    }
  | UnmeasuredSinceBase;

export type BaseComparability =
  | { readonly comparable: "yes" }
  | {
      readonly comparable: "no";
      readonly touched: Extract<TouchedSet, { readonly measured: "no" | "later-change" }>;
    };

export type VendoredChangesRequest = {
  readonly vendored: readonly VendoredFolder[];
  readonly excluded: readonly RepoPath[];
};

export type BaseReads = {
  readonly records: (request: {
    readonly source: Pick<RecordsSource, "readAt">;
  }) => Result<RecordsAtBase, HoneRecordsFailure>;
  readonly renamed: () => RenamedSinceBase;
  readonly changedFiles: () => ChangedFiles;
  readonly vendoredChanges: (request: VendoredChangesRequest) => VendoredChanges;
  readonly changes: () => ChangesSinceBase;
  readonly comparability: () => BaseComparability;
  readonly landing: (request: LandingDirectivesRequest) => Promise<readonly LandingEscape[]>;
};

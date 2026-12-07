import type { HoneRecordsFailure } from "../../../domain/records/hone-records-failure.ts";
import type { RecordsAtBase } from "../../../domain/records/hone-records/hone-record.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { BaseRevisionAvailability } from "../../../domain/repository/base-revision-availability.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import type { RenamedSinceBase } from "../../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ResolvedBase } from "../../../domain/repository/resolved-base.ts";
import type { Result } from "../../../domain/result.ts";
import type { GitPort } from "../../ports/git-port.ts";
import type { RecordsSource } from "../../ports/records/records-source.ts";
import { readRecordsAtBase } from "../../records/read-hone-records.ts";
import { readDiffSinceCommit } from "../touched-set/read-diff-since-commit.ts";
import { readRenamedSinceBase } from "../touched-set/renamed-since-base.ts";

export type ChangesSinceBase =
  | {
      readonly measured: "yes";
      readonly paths: ReadonlySet<RepoPath>;
      readonly landingRevision: Commit;
    }
  | Unmeasured;

type Unmeasured = { readonly measured: "no"; readonly base: BaseRevisionAvailability };

export type BaseReads = {
  readonly records: (request: {
    readonly source: Pick<RecordsSource, "readAt">;
  }) => Result<RecordsAtBase, HoneRecordsFailure>;
  readonly renamed: () => RenamedSinceBase;
  readonly changes: () => ChangesSinceBase;
};

export const createBaseReads = (request: {
  readonly base: ResolvedBase;
  readonly repoRoot: AbsolutePath;
  readonly git: Pick<GitPort, "changedSince" | "renamedSince">;
}): BaseReads => {
  const { base, repoRoot, git } = request;
  if (base.measured === "no") {
    const unmeasured: Unmeasured = { measured: "no", base: base.base };
    return {
      records: () => ({ outcome: "ok", value: unmeasured }),
      renamed: () => unmeasured,
      changes: () => unmeasured,
    };
  }
  return {
    records: ({ source }) => readRecordsAtBase({ source, recordsAt: base.recordsAt }),
    renamed: () => readRenamedSinceBase({ repoRoot, since: base.changesSince, git }),
    changes: () => {
      const changed = readDiffSinceCommit({ repoRoot, since: base.changesSince, git });
      return changed.measured === "no"
        ? changed
        : { measured: "yes", paths: changed.paths, landingRevision: base.recordsAt };
    },
  };
};

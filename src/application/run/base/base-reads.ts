import { createHeldRead } from "../../../domain/held-read.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ResolvedBase } from "../../../domain/repository/resolved-base.ts";
import type { BaseReads, UnmeasuredSinceBase } from "../../ports/base-reads.ts";
import type { LandingDirectivesPort } from "../../ports/engine/landing-directives-port.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { readRecordsAtBase } from "../../records/read-hone-records.ts";
import { readBaseComparability } from "../touched-set/base-comparability.ts";
import { readDiffSinceCommit } from "../touched-set/read-diff-since-commit.ts";
import { readRenamedSinceBase } from "../touched-set/renamed-since-base.ts";
import {
  type MapSettingsTextToVendored,
  readVendoredChanges,
} from "../touched-set/vendored-changes.ts";

export const createBaseReads = (request: {
  readonly base: ResolvedBase;
  readonly repoRoot: AbsolutePath;
  readonly settingsFile: RepoPath;
  readonly git: Pick<GitPort, "changedSince" | "renamedSince" | "textInBase">;
  readonly directives: LandingDirectivesPort;
  readonly mapSettingsTextToVendored: MapSettingsTextToVendored;
}): BaseReads => {
  const { base, repoRoot, settingsFile, git, directives } = request;
  if (base.measured === "no") {
    const unmeasured: UnmeasuredSinceBase = { measured: "no", base: base.base };
    return {
      records: () => ({ outcome: "ok", value: unmeasured }),
      renamed: () => unmeasured,
      changedFiles: () => unmeasured,
      vendoredChanges: () => unmeasured,
      changes: () => unmeasured,
      comparability: () => ({ comparable: "no", touched: unmeasured }),
      landing: ({ pairs }) =>
        Promise.resolve(
          pairs.map(({ check, file, ruleSet }) => ({ check, file, ruleSet, landing: "unread" })),
        ),
    };
  }
  const changedFiles = createHeldRead({
    read: () => readDiffSinceCommit({ repoRoot, since: base.commit, git }),
  });
  const renamed = createHeldRead({
    read: () => readRenamedSinceBase({ repoRoot, since: base.commit, git }),
  });
  return {
    records: ({ source }) => readRecordsAtBase({ source, recordsAt: base.commit }),
    renamed,
    changedFiles,
    vendoredChanges: (vendored) =>
      readVendoredChanges({
        ...vendored,
        repoRoot,
        commit: base.commit,
        settingsFile,
        git,
        mapSettingsTextToVendored: request.mapSettingsTextToVendored,
        changedFiles,
        renamed,
      }),
    changes: () => {
      const changed = changedFiles();
      return changed.measured === "no"
        ? changed
        : { measured: "yes", paths: changed.paths, landingRevision: base.commit };
    },
    comparability: () =>
      readBaseComparability({ repoRoot, commit: base.commit, settingsFile, git }),
    landing: (landing) => directives.read({ ...landing, repoRoot, commit: base.commit }),
  };
};

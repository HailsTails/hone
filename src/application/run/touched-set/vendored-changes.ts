import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { ChangedFiles } from "../../../domain/repository/changed-files.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import { createGitFailedAvailability } from "../../../domain/repository/git-failed-availability.ts";
import type { RenamedSinceBase } from "../../../domain/repository/renamed-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import {
  mapPathsToVendoredFolderChanges,
  type VendoredChanges,
} from "../../../domain/repository/vendored-changes.ts";
import type { VendoredFolder } from "../../../domain/settings/vendored.ts";
import type { VendoredChangesRequest } from "../../ports/base-reads.ts";
import type { GitPort } from "../../ports/git-port.ts";

export type MapSettingsTextToVendored = (request: {
  readonly text: string;
}) => readonly VendoredFolder[];

export const readVendoredChanges = (
  request: VendoredChangesRequest & {
    readonly repoRoot: AbsolutePath;
    readonly commit: Commit;
    readonly settingsFile: RepoPath;
    readonly git: Pick<GitPort, "textInBase">;
    readonly mapSettingsTextToVendored: MapSettingsTextToVendored;
    readonly changedFiles: () => ChangedFiles;
    readonly renamed: () => RenamedSinceBase;
  },
): VendoredChanges => {
  const { repoRoot, commit, vendored, excluded } = request;
  const changed = request.changedFiles();
  if (changed.measured === "no") return changed;
  const renamed = request.renamed();
  if (renamed.measured === "no") return renamed;
  const settings = request.git.textInBase({ repoRoot, commit, file: request.settingsFile });
  if (settings.outcome === "failed") {
    return {
      measured: "no",
      base: createGitFailedAvailability({ revision: commit, failure: settings.error }),
    };
  }
  return {
    measured: "yes",
    folders: mapPathsToVendoredFolderChanges({
      paths: [...changed.paths, ...[...renamed.renamed.values()].map(({ basePath }) => basePath)],
      vendored,
      vendoredAtBase:
        settings.value.presence === "present-in-base"
          ? request.mapSettingsTextToVendored({ text: settings.value.text })
          : [],
      excluded,
    }),
  };
};

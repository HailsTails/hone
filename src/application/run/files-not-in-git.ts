import type { FileNotInGit } from "../../domain/report/run-report.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { typescriptFilesOf } from "../../domain/repository/checked-tree.ts";
import { exclusionOf } from "../../domain/repository/exclusion.ts";
import { mapPathToFixturePlace } from "../../domain/repository/fixture-files.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { mapNameToVendoredPlace } from "../../domain/repository/vendored-files.ts";
import type { FolderFixtures } from "../../domain/settings/folder-fixtures.ts";
import { createNestedRepositories } from "../../domain/settings/nested-repositories.ts";
import { SETTINGS_FILE_NAME } from "../../domain/settings/settings-file.ts";
import type { VendoredFolder } from "../../domain/settings/vendored.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { GitPort } from "../ports/git-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";

export const readFilesNotInGit = (request: {
  readonly git: Pick<GitPort, "entriesNotInGit">;
  readonly fileText: Pick<FileTextPort, "exists">;
  readonly path: Pick<PathPort, "join">;
  readonly repoRoot: AbsolutePath;
  readonly excluded: readonly RepoPath[];
  readonly fixtures: readonly FolderFixtures[];
  readonly vendored: readonly VendoredFolder[];
  readonly nestedRepositories: readonly RepoPath[];
}): readonly FileNotInGit[] => {
  const listed = request.git.entriesNotInGit({ repoRoot: request.repoRoot });
  if (listed.outcome === "failed") {
    return [{ kind: "unlisted", failure: listed.error }];
  }
  const unheld = listed.value.filter((entry) => entry.kind === "unheld");
  const paths = listed.value.flatMap((entry) => (entry.kind === "file" ? [entry.path] : []));
  const included = paths.filter(
    (path) => exclusionOf({ path, excluded: request.excluded }) === "checked",
  );
  const nested = [
    ...request.nestedRepositories,
    ...createNestedRepositories({ tracked: included, settingsFile: SETTINGS_FILE_NAME }),
  ];
  const files: readonly FileNotInGit[] = typescriptFilesOf({ tracked: included })
    .filter((path) => exclusionOf({ path, excluded: nested }) === "checked")
    .filter(
      (path) => mapNameToVendoredPlace({ name: path, vendored: request.vendored }) === "checked",
    )
    .filter((path) => mapPathToFixturePlace({ path, fixtures: request.fixtures }) === "checked")
    .filter(
      (path) =>
        request.fileText.exists({
          path: request.path.join({ segments: [request.repoRoot, path] }),
        }) === "present",
    )
    .map((path) => ({ kind: "file", path }));
  return [...files, ...unheld];
};

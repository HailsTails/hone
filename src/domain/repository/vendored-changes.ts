import type { VendoredFolder } from "../settings/vendored.ts";
import type { BaseRevisionAvailability } from "./base-revision-availability.ts";
import { exclusionOf } from "./exclusion.ts";
import type { RepoPath } from "./repo-path-types.ts";
import { mapFileToDeepestFolder } from "./repository-folder.ts";

export type VendoredFolderChange = VendoredFolder & {
  readonly since: "same-version" | "new-version";
  readonly files: readonly RepoPath[];
};

export type VendoredChanges =
  | { readonly measured: "yes"; readonly folders: readonly VendoredFolderChange[] }
  | { readonly measured: "no"; readonly base: BaseRevisionAvailability };

export const VENDORED_CHANGES_WITHOUT_BASE: VendoredChanges = {
  measured: "no",
  base: { state: "not-given" },
};

export const listVendoredChangePaths = (changes: VendoredChanges): readonly RepoPath[] =>
  changes.measured === "yes" ? changes.folders.flatMap(({ files }) => files) : [];

export const listVendoredEdits = (changes: VendoredChanges): readonly RepoPath[] =>
  changes.measured === "yes"
    ? changes.folders.flatMap(({ since, files }) => (since === "same-version" ? files : []))
    : [];

export const mapPathsToVendoredFolderChanges = (request: {
  readonly paths: Iterable<RepoPath>;
  readonly vendored: readonly VendoredFolder[];
  readonly vendoredAtBase: readonly VendoredFolder[];
  readonly excluded: readonly RepoPath[];
}): readonly VendoredFolderChange[] => {
  const { vendored, vendoredAtBase, excluded } = request;
  const folders = vendored.map(({ folder }) => folder);
  const checked = [...new Set(request.paths)].filter(
    (file) => exclusionOf({ path: file, excluded }) === "checked",
  );
  const byFolder = Map.groupBy(checked, (file) => mapFileToDeepestFolder({ folders, file }));
  return vendored.map((declared) => ({
    ...declared,
    since: vendoredAtBase.some(
      ({ folder, version }) => folder === declared.folder && version === declared.version,
    )
      ? "same-version"
      : "new-version",
    files: (byFolder.get(declared.folder) ?? []).toSorted(),
  }));
};

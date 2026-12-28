import type { VendoredFolder } from "../settings/vendored.ts";
import type { RepoPath } from "./repo-path-types.ts";
import { mapFileToDeepestFolder } from "./repository-folder.ts";
import type { SetAsideFolder } from "./set-aside-folder.ts";

export type VendoredPlace = "vendored" | "checked";

type VendoredFolders = readonly Pick<VendoredFolder, "folder">[];

const findVendoredFolder = (request: {
  readonly name: string;
  readonly vendored: VendoredFolders;
}): RepoPath | undefined =>
  mapFileToDeepestFolder({
    folders: request.vendored.map(({ folder }) => folder),
    file: request.name,
  });

export const mapNameToVendoredPlace = (request: {
  readonly name: string;
  readonly vendored: VendoredFolders;
}): VendoredPlace => (findVendoredFolder(request) === undefined ? "checked" : "vendored");

export const mapVendoredFilesToFolders = (request: {
  readonly files: readonly RepoPath[];
  readonly vendored: VendoredFolders;
}): readonly SetAsideFolder[] => {
  const byFolder = Map.groupBy(request.files, (name) =>
    findVendoredFolder({ name, vendored: request.vendored }),
  );
  return request.vendored
    .map(({ folder }) => ({ folder, files: byFolder.get(folder)?.length ?? 0 }))
    .filter(({ files }) => files > 0);
};

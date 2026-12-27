import type { OwnPackage } from "../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { createDiskFile } from "./disk-file.ts";
import { locatedPackageManifestOf } from "./pieces/dependency-files.ts";
import type { WalkerDisk } from "./pieces/walker-piece.ts";

export const readOwnPackages = (request: {
  readonly disk: WalkerDisk;
  readonly files: readonly RepoPath[];
}): readonly OwnPackage[] => {
  const { disk, files } = request;
  return files.flatMap((file) => {
    const manifest = locatedPackageManifestOf(createDiskFile({ disk, file }));
    const name = manifest.outcome === "ok" ? manifest.value?.get("name")?.value : undefined;
    return typeof name === "string" ? [{ name, manifest: file }] : [];
  });
};

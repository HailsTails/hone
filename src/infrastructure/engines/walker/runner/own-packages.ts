import type { OwnPackage } from "../../../../domain/repository/import-target.ts";
import { locatedPackageManifestOf } from "./pieces/dependency-files.ts";
import type { WalkerRepository } from "./pieces/walker-piece.ts";

export const readOwnPackages = (request: {
  readonly repository: WalkerRepository;
}): readonly OwnPackage[] => {
  const { disk, files } = request.repository;
  return files.flatMap((file) => {
    const manifest = locatedPackageManifestOf({
      file,
      readText: () => {
        const text = disk.readText({ path: `${disk.root}/${file}` });
        return text.outcome === "ok"
          ? text
          : {
              outcome: "failed",
              error: { kind: "file-unreadable", file, detail: text.error.detail },
            };
      },
    });
    const name = manifest.outcome === "ok" ? manifest.value?.get("name")?.value : undefined;
    return typeof name === "string" ? [{ name, manifest: file }] : [];
  });
};

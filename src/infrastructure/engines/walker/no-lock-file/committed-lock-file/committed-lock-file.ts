import { locatedPackageManifestOf } from "../../runner/pieces/dependency-files.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const DEPENDENCY_SECTIONS = ["dependencies", "devDependencies", "optionalDependencies"];
const LOCK_FILE =
  /(?:^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/;

const directoryOf = (file: string): string => file.slice(0, file.lastIndexOf("/") + 1);

export const check: WalkerPiece = {
  createCheck: ({ bindings, repository }) => {
    const lockDirectories = repository.files
      .filter((file) => LOCK_FILE.test(file))
      .map(directoryOf);
    return {
      outcome: "ok",
      value: {
        createFileCheck: (file) => {
          const manifest = locatedPackageManifestOf(file);
          if (manifest.outcome === "failed") return manifest;
          const { value: packageManifest } = manifest;
          if (packageManifest === undefined) return { outcome: "ok", value: { kind: "skipped" } };
          const site = DEPENDENCY_SECTIONS.map((section) => packageManifest.get(section)).find(
            (field) => field !== undefined && field.fields.size > 0,
          );
          const covered = lockDirectories.some((directory) => file.file.startsWith(directory));
          const hits =
            site !== undefined && !covered
              ? bindings.map(({ address }) => ({
                  check: address,
                  anchor: site.anchor,
                  snippet: site.snippet,
                }))
              : [];
          return { outcome: "ok", value: { kind: "complete", hits } };
        },
        readHits: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};

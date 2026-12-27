import type { ImportReach, OwnPackage } from "../../../../domain/repository/import-target.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { mapManifestToWorkspaceMembership } from "../../../../domain/repository/workspace-membership.ts";
import { mapEditionToReach } from "../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { ImportForm } from "../../../../domain/runner/written-import-types.ts";
import { createResolvedModuleReader, type ReadResolvedModule } from "./import-targets.ts";
import { readOwnPackages } from "./own-packages.ts";
import type { WalkerRepository } from "./pieces/walker-piece.ts";
import type { SyntaxApi } from "./toolchain/typescript-parse.ts";
import { readWorkspaceGlobs } from "./workspace-globs.ts";

export type TargetReach = ImportReach["reach"];

export type ReachingBinding = { readonly binding: CheckBinding; readonly reach: TargetReach };

export type DeclaredTargets = {
  readonly readOwnPackages: () => readonly OwnPackage[];
  readonly readResolvedModule: ReadResolvedModule;
};

export const mapBindingToReach = (request: {
  readonly binding: CheckBinding;
  readonly introducedIn: WrittenEdition;
}): ReachingBinding => ({
  binding: request.binding,
  reach:
    mapEditionToReach({ edition: request.binding.edition, introducedIn: request.introducedIn }) ===
    "reached"
      ? "declared"
      : "relative",
});

export const createDeclaredTargets = (request: {
  readonly repository: WalkerRepository;
  readonly syntaxApi: SyntaxApi;
  readonly uncheckedFiles: readonly RepoPath[];
}): DeclaredTargets => {
  const { repository, syntaxApi } = request;
  const ownPackages = new Map<"repository", readonly OwnPackage[]>();
  const resolvedModuleReaders = new Map<"repository", ReadResolvedModule>();
  return {
    readOwnPackages: () => {
      const known = ownPackages.get("repository");
      if (known !== undefined) return known;
      const files = [...repository.files, ...request.uncheckedFiles];
      const globs = readWorkspaceGlobs({ disk: repository.disk, files });
      const read = readOwnPackages({ disk: repository.disk, files }).filter(
        ({ manifest }) => mapManifestToWorkspaceMembership({ manifest, globs }) === "member",
      );
      ownPackages.set("repository", read);
      return read;
    },
    readResolvedModule: (target) => {
      const known = resolvedModuleReaders.get("repository");
      if (known !== undefined) return known(target);
      const reader = createResolvedModuleReader({ repository, syntaxApi });
      resolvedModuleReaders.set("repository", reader);
      return reader(target);
    },
  };
};

export const createImportReach = (request: {
  readonly declaredTargets: DeclaredTargets;
  readonly file: RepoPath;
  readonly specifier: string;
  readonly form: ImportForm["form"];
  readonly reach: TargetReach;
  readonly mapFileToHolding: (request: { readonly file: RepoPath }) => "held" | "unheld";
}): ImportReach => {
  if (request.reach === "relative") return { reach: "relative" };
  const { readOwnPackages: readPackages, readResolvedModule } = request.declaredTargets;
  const { file, specifier, form } = request;
  return {
    reach: "declared",
    readOwnPackages: readPackages,
    readResolvedModule: () => readResolvedModule({ file, specifier, form }),
    mapFileToHolding: request.mapFileToHolding,
  };
};

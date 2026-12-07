import { dependencyOf } from "../../../../../domain/records/answering/outside-dependency.ts";
import { PACKAGE_MANIFEST } from "../../../../../domain/repository/package-manifest.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import { locatedPackageManifestOf } from "../../runner/pieces/dependency-files.ts";
import type { PieceHit, WalkerPiece, WalkerRepository } from "../../runner/pieces/walker-piece.ts";

const DEPENDENCY_SECTIONS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;

const NPM_ALIAS = "npm:";

type ManifestEntry = { readonly name: string; readonly value: unknown };

const mapEntryToDependency = (entry: ManifestEntry): string =>
  typeof entry.value === "string" && entry.value.startsWith(NPM_ALIAS)
    ? dependencyOf({ specifier: entry.value })
    : entry.name;

const readWorkspaceNames = (request: {
  readonly repository: WalkerRepository;
}): Result<ReadonlySet<string>, PieceFailure> => {
  const { repository } = request;
  const manifests = repository.files.filter((file) => PACKAGE_MANIFEST.test(file));
  const read = manifests.map((file: RepoPath) =>
    locatedPackageManifestOf({
      file,
      readText: () => {
        const text = repository.disk.textAt({ path: `${repository.disk.root}/${file}` });
        return text.outcome === "failed"
          ? {
              outcome: "failed",
              error: { kind: "file-unreadable", file, detail: text.error.detail },
            }
          : text;
      },
    }),
  );
  const failed = read.find((each) => each.outcome === "failed");
  if (failed?.outcome === "failed") return failed;
  return {
    outcome: "ok",
    value: new Set(
      read.flatMap((each) => {
        const name = each.outcome === "ok" ? each.value?.get("name")?.value : undefined;
        return typeof name === "string" ? [name] : [];
      }),
    ),
  };
};

const mapBindingsToHits = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly dependency: string;
  readonly hit: Omit<PieceHit, "check" | "specifics">;
}): readonly PieceHit[] =>
  request.bindings.map(({ address }) => ({
    ...request.hit,
    check: address,
    specifics: { "outside-party": request.dependency },
  }));

export const check: WalkerPiece = {
  prepare: ({ bindings, repository }) => {
    const workspace = readWorkspaceNames({ repository });
    if (workspace.outcome === "failed") return workspace;
    return {
      outcome: "ok",
      value: {
        prepareFile: (file) => {
          const manifest = locatedPackageManifestOf(file);
          if (manifest.outcome === "failed") return manifest;
          const fields = manifest.value;
          if (fields === undefined) return { outcome: "ok", value: { kind: "skipped" } };
          const listed = DEPENDENCY_SECTIONS.flatMap((section) => [
            ...(fields.get(section)?.fields ?? new Map()),
          ]).map(([name, field]) => ({
            dependency: mapEntryToDependency({ name, value: field.value }),
            field,
          }));
          const firstByDependency = [...Map.groupBy(listed, ({ dependency }) => dependency)].map(
            ([dependency, [first]]) => ({ dependency, first }),
          );
          const hits = firstByDependency.flatMap(({ dependency, first }) =>
            first === undefined || workspace.value.has(dependency)
              ? []
              : mapBindingsToHits({
                  bindings,
                  dependency,
                  hit: { anchor: first.field.anchor, snippet: first.field.snippet },
                }),
          );
          return { outcome: "ok", value: { kind: "complete", hits } };
        },
        finish: () => ({ outcome: "ok", value: [] }),
      },
    };
  },
};

import {
  dependencyOf,
  NPM_PREFIX,
} from "../../../../../domain/records/answering/outside-dependency.ts";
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

const WORKSPACE_PROTOCOL = "workspace:";
const LOCAL_PROTOCOLS: readonly string[] = ["file:", "link:"];

type ManifestEntry = { readonly name: string; readonly value: unknown };

type Ownership = "own" | "outside";

const mapEntryToDependency = (entry: ManifestEntry): string =>
  typeof entry.value === "string" && entry.value.startsWith(NPM_PREFIX)
    ? dependencyOf({ specifier: entry.value })
    : entry.name;

const mapSpecToFolder = (request: {
  readonly manifest: RepoPath;
  readonly spec: string;
}): readonly string[] | undefined =>
  request.spec
    .split("/")
    .reduce<readonly string[] | undefined>(
      (folder, segment) =>
        folder === undefined || segment === "." || segment === ""
          ? folder
          : segment === ".."
            ? folder.length === 0
              ? undefined
              : folder.slice(0, -1)
            : [...folder, segment],
      request.manifest.split("/").slice(0, -1),
    );

const mapLocalSpecToOwnership = (request: {
  readonly manifest: RepoPath;
  readonly spec: string;
  readonly tracked: readonly RepoPath[];
}): Ownership => {
  const protocol = LOCAL_PROTOCOLS.find((each) => request.spec.startsWith(each));
  const folder =
    protocol === undefined
      ? undefined
      : mapSpecToFolder({ manifest: request.manifest, spec: request.spec.slice(protocol.length) });
  const prefix = folder === undefined || folder.length === 0 ? "" : `${folder.join("/")}/`;
  return folder !== undefined && request.tracked.some((file) => file.startsWith(prefix))
    ? "own"
    : "outside";
};

const mapEntryToOwnership = (request: {
  readonly entry: ManifestEntry;
  readonly manifest: RepoPath;
  readonly tracked: readonly RepoPath[];
  readonly workspace: ReadonlySet<string>;
}): Ownership => {
  const { entry } = request;
  if (request.workspace.has(mapEntryToDependency(entry))) return "own";
  if (typeof entry.value !== "string") return "outside";
  return entry.value.startsWith(WORKSPACE_PROTOCOL)
    ? "own"
    : mapLocalSpecToOwnership({ ...request, spec: entry.value });
};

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
            ...(fields.get(section)?.fields ?? []),
          ]).flatMap(([name, field]) => {
            const entry = { name, value: field.value };
            return mapEntryToOwnership({
              entry,
              manifest: file.file,
              tracked: repository.files,
              workspace: workspace.value,
            }) === "own"
              ? []
              : [{ dependency: mapEntryToDependency(entry), field }];
          });
          const firstByDependency = [...Map.groupBy(listed, ({ dependency }) => dependency)].map(
            ([dependency, [first]]) => ({ dependency, first }),
          );
          const hits = firstByDependency.flatMap(({ dependency, first }) =>
            first === undefined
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

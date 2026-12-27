import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import {
  type ListedEntry,
  mapListedEntriesToPaths,
} from "../../../domain/repository/listed-entry.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { FoundTreeFailure } from "../../../domain/repository/upgrade/found-tree-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { FileTextPort } from "../../ports/file-system/file-text-port.ts";
import type { GitPort } from "../../ports/git-port.ts";
import type { PathPort } from "../../ports/host/path-port.ts";
import type { FoundTreeFileText, FoundTreeTextPort } from "../../ports/upgrade/found-tree-text.ts";

export type FoundTreeChanges = {
  readonly written: readonly RepoPath[];
  readonly removed: readonly RepoPath[];
};

type TreeReach = {
  readonly fileText: Pick<FileTextPort, "read" | "exists">;
  readonly path: PathPort;
};

type TextQuery = { readonly repoRoot: AbsolutePath; readonly file: RepoPath };

const readTextInTree = (
  request: TreeReach & { readonly query: TextQuery },
): Result<FoundTreeFileText, FoundTreeFailure> => {
  const path = request.path.join({ segments: [request.query.repoRoot, request.query.file] });
  if (request.fileText.exists({ path }) === "absent") {
    return { outcome: "ok", value: { presence: "absent-from-tree" } };
  }
  const read = request.fileText.read({ path });
  return read.outcome === "ok"
    ? { outcome: "ok", value: { presence: "present-in-tree", text: read.value } }
    : {
        outcome: "failed",
        error: {
          kind: "found-tree-file-unreadable",
          file: request.query.file,
          detail: read.error.detail,
        },
      };
};

const mapTrackedToUpgraded = (
  request: FoundTreeChanges & {
    readonly tracked: Result<readonly ListedEntry[], GitFailure>;
  },
): Result<readonly ListedEntry[], GitFailure> => {
  if (request.tracked.outcome === "failed") {
    return request.tracked;
  }
  const kept = request.tracked.value.filter(
    (entry) => entry.kind === "unheld" || !request.removed.includes(entry.path),
  );
  const keptPaths = mapListedEntriesToPaths({ entries: kept });
  const added = request.written
    .filter((path) => !keptPaths.includes(path))
    .map((path): ListedEntry => ({ kind: "file", path }));
  return { outcome: "ok", value: [...kept, ...added] };
};

export const createFoundTreeGit = (
  request: { readonly git: Pick<GitPort, "trackedEntries"> } & FoundTreeChanges,
): Pick<GitPort, "trackedEntries"> => ({
  trackedEntries: (query) =>
    mapTrackedToUpgraded({
      tracked: request.git.trackedEntries(query),
      written: request.written,
      removed: request.removed,
    }),
});

export const createFoundTreeText = (request: TreeReach): FoundTreeTextPort => ({
  readText: (query) => readTextInTree({ ...request, query }),
});

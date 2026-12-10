import type { Commit } from "./commit-types.ts";
import type { HistoryCommit } from "./history-commit.ts";
import type { RepoPath } from "./repo-path-types.ts";

export type ModuleChangeAt = { readonly commit: Commit; readonly path: RepoPath };

export type LastThreeChanges =
  | {
      readonly judged: "three-changes";
      readonly changes: readonly [ModuleChangeAt, ModuleChangeAt, ModuleChangeAt];
    }
  | { readonly judged: "fewer-changes" };

type PathEvent = {
  readonly age: number;
  readonly commit: Commit;
  readonly path: RepoPath;
  readonly renamedFrom: RepoPath | "not-renamed";
};

const CHANGES_JUDGED = 3;

const mapCommitsToPathEvents = (request: {
  readonly commits: readonly HistoryCommit[];
}): ReadonlyMap<RepoPath, readonly PathEvent[]> =>
  Map.groupBy(
    request.commits.flatMap(({ commit, changes }, age) =>
      changes.map((change): PathEvent =>
        change.kind === "renamed"
          ? { age, commit, path: change.to, renamedFrom: change.from }
          : { age, commit, path: change.path, renamedFrom: "not-renamed" },
      ),
    ),
    ({ path }) => path,
  );

const readChangesOlderThan = (request: {
  readonly events: ReadonlyMap<RepoPath, readonly PathEvent[]>;
  readonly path: RepoPath;
  readonly olderThan: number;
  readonly wanted: number;
}): readonly ModuleChangeAt[] => {
  const older = (request.events.get(request.path) ?? []).filter(
    ({ age }) => age > request.olderThan,
  );
  const rename = older.find(
    (event): event is PathEvent & { readonly renamedFrom: RepoPath } =>
      event.renamedFrom !== "not-renamed",
  );
  const kept = (rename === undefined ? older : older.slice(0, older.indexOf(rename) + 1))
    .slice(0, request.wanted)
    .map(({ commit, path }) => ({ commit, path }));
  return rename === undefined || kept.length >= request.wanted
    ? kept
    : [
        ...kept,
        ...readChangesOlderThan({
          events: request.events,
          path: rename.renamedFrom,
          olderThan: rename.age,
          wanted: request.wanted - kept.length,
        }),
      ];
};

export const mapCommitsToLastThreeChanges = (request: {
  readonly commits: readonly HistoryCommit[];
  readonly modules: readonly RepoPath[];
}): ReadonlyMap<RepoPath, LastThreeChanges> => {
  const events = mapCommitsToPathEvents({ commits: request.commits });
  return new Map(
    request.modules.map((module): readonly [RepoPath, LastThreeChanges] => {
      const [newest, middle, oldest] = readChangesOlderThan({
        events,
        path: module,
        olderThan: -1,
        wanted: CHANGES_JUDGED,
      });
      return [
        module,
        newest === undefined || middle === undefined || oldest === undefined
          ? { judged: "fewer-changes" }
          : { judged: "three-changes", changes: [newest, middle, oldest] },
      ];
    }),
  );
};

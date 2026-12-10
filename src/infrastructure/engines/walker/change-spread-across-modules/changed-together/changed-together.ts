import type { Commit } from "../../../../../domain/repository/commit-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";

export type ModuleChange = { readonly commit: Commit; readonly edits: readonly string[] };

export type LastThreeChanges = readonly [ModuleChange, ModuleChange, ModuleChange];

export type ModuleHistory = { readonly module: RepoPath; readonly changes: LastThreeChanges };

export type ChangedTogether = {
  readonly module: RepoPath;
  readonly partners: readonly RepoPath[];
  readonly commits: readonly [Commit, Commit, Commit];
};

type EditSharing = "shared-in-every-change" | "not-shared";

const mapChangesToCommitKey = (request: { readonly changes: LastThreeChanges }): string =>
  request.changes
    .map(({ commit }) => commit)
    .toSorted()
    .join(" ");

const mapPairToEditSharing = (request: {
  readonly history: ModuleHistory;
  readonly other: ModuleHistory;
}): EditSharing =>
  request.history.changes.every(({ commit, edits }) =>
    request.other.changes.some(
      (otherChange) =>
        otherChange.commit === commit && edits.some((edit) => otherChange.edits.includes(edit)),
    ),
  )
    ? "shared-in-every-change"
    : "not-shared";

const mapGroupToChangedTogether = (request: {
  readonly group: readonly ModuleHistory[];
}): readonly ChangedTogether[] =>
  request.group.flatMap((history) => {
    const partners = request.group
      .filter(
        (other) =>
          other.module !== history.module &&
          mapPairToEditSharing({ history, other }) === "shared-in-every-change",
      )
      .map(({ module }) => module);
    const [newest, middle, oldest] = history.changes;
    return partners.length === 0
      ? []
      : [
          {
            module: history.module,
            partners,
            commits: [newest.commit, middle.commit, oldest.commit],
          },
        ];
  });

export const mapHistoriesToChangedTogether = (request: {
  readonly histories: readonly ModuleHistory[];
}): readonly ChangedTogether[] =>
  [
    ...Map.groupBy(request.histories, ({ changes }) => mapChangesToCommitKey({ changes })).values(),
  ].flatMap((group) => mapGroupToChangedTogether({ group }));

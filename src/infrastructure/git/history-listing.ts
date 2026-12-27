import type { GitFault } from "../../domain/repository/git-fault.ts";
import type { HistoryCommit, HistoryPathChange } from "../../domain/repository/history-commit.ts";
import type { Result } from "../../domain/result.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import { commitSchema } from "./commit.ts";

const HISTORY_ENTRY =
  /\n?commit (?<commit>[^\0]*)\0|\n?(?<pairedStatus>[RC]\d*)\0(?<from>[^\0]+)\0(?<to>[^\0]+)\0|\n?(?![RC])[A-Z]\d*\0(?<path>[^\0]+)\0/gy;

export const RENAME_STATUS = /^R/;

type ListedEntry =
  | { readonly kind: "commit"; readonly text: string }
  | { readonly kind: "change"; readonly change: Result<HistoryPathChange, GitFault> };

const mapPathToChange = (text: string): Result<HistoryPathChange, GitFault> => {
  const path = repoPathSchema.safeParse(text);
  return path.success
    ? { outcome: "ok", value: { kind: "changed", path: path.data } }
    : { outcome: "failed", error: { kind: "path-not-a-repo-path", path: text } };
};

const mapPairToChange = (request: {
  readonly status: string;
  readonly from: string;
  readonly to: string;
}): Result<HistoryPathChange, GitFault> => {
  if (!RENAME_STATUS.test(request.status)) {
    return mapPathToChange(request.to);
  }
  const from = repoPathSchema.safeParse(request.from);
  const to = repoPathSchema.safeParse(request.to);
  if (!from.success) {
    return { outcome: "failed", error: { kind: "path-not-a-repo-path", path: request.from } };
  }
  return to.success
    ? { outcome: "ok", value: { kind: "renamed", from: from.data, to: to.data } }
    : { outcome: "failed", error: { kind: "path-not-a-repo-path", path: request.to } };
};

const mapMatchToEntry = (groups: Partial<Record<string, string>>): ListedEntry => {
  if (groups.commit !== undefined) {
    return { kind: "commit", text: groups.commit };
  }
  if (groups.pairedStatus !== undefined && groups.from !== undefined && groups.to !== undefined) {
    return {
      kind: "change",
      change: mapPairToChange({ status: groups.pairedStatus, from: groups.from, to: groups.to }),
    };
  }
  return groups.path === undefined
    ? {
        kind: "change",
        change: { outcome: "failed", error: { kind: "history-listing-incomplete" } },
      }
    : { kind: "change", change: mapPathToChange(groups.path) };
};

const mapListedToCommit = (request: {
  readonly text: string;
  readonly changes: readonly ListedEntry[];
}): Result<HistoryCommit, GitFault> => {
  const commit = commitSchema.safeParse(request.text);
  if (!commit.success) {
    return {
      outcome: "failed",
      error: { kind: "commit-name-refused", text: request.text },
    };
  }
  const changes = request.changes.flatMap((entry) =>
    entry.kind === "change" ? [entry.change] : [],
  );
  const refused = changes.find((change) => change.outcome === "failed");
  if (refused !== undefined && refused.outcome === "failed") {
    return refused;
  }
  return {
    outcome: "ok",
    value: {
      commit: commit.data,
      changes: changes.flatMap((change) => (change.outcome === "ok" ? [change.value] : [])),
    },
  };
};

const mapEntriesToCommits = (
  entries: readonly ListedEntry[],
): Result<readonly HistoryCommit[], GitFault> => {
  const [first] = entries;
  if (first !== undefined && first.kind !== "commit") {
    return { outcome: "failed", error: { kind: "change-before-commit" } };
  }
  const starts = entries.flatMap((entry, index) =>
    entry.kind === "commit" ? [{ index, text: entry.text }] : [],
  );
  const commits = starts.map(({ index, text }, order) =>
    mapListedToCommit({
      text,
      changes: entries.slice(index + 1, starts.at(order + 1)?.index ?? entries.length),
    }),
  );
  const refused = commits.find((commit) => commit.outcome === "failed");
  if (refused !== undefined && refused.outcome === "failed") {
    return refused;
  }
  return {
    outcome: "ok",
    value: commits.flatMap((commit) => (commit.outcome === "ok" ? [commit.value] : [])),
  };
};

export const mapLogToHistoryCommits = (request: {
  readonly stdout: string;
}): Result<readonly HistoryCommit[], GitFault> => {
  const matches = [...request.stdout.matchAll(HISTORY_ENTRY)];
  const consumed = matches.reduce((length, match) => length + match[0].length, 0);
  if (consumed !== request.stdout.length) {
    return {
      outcome: "failed",
      error: { kind: "history-listing-incomplete" },
    };
  }
  return mapEntriesToCommits(matches.map(({ groups }) => mapMatchToEntry(groups ?? {})));
};

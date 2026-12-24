import type { HistoryCommit, HistoryPathChange } from "../../domain/repository/history-commit.ts";
import type { Result } from "../../domain/result.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import { commitSchema } from "./commit.ts";

const HISTORY_ENTRY =
  /\n?commit (?<commit>[^\0]*)\0|\n?(?<pairedStatus>[RC]\d*)\0(?<from>[^\0]+)\0(?<to>[^\0]+)\0|\n?(?![RC])[A-Z]\d*\0(?<path>[^\0]+)\0/gy;

export const RENAME_STATUS = /^R/;

type ListedEntry =
  | { readonly kind: "commit"; readonly text: string }
  | { readonly kind: "change"; readonly change: Result<HistoryPathChange, string> };

const mapPathToChange = (text: string): Result<HistoryPathChange, string> => {
  const path = repoPathSchema.safeParse(text);
  return path.success
    ? { outcome: "ok", value: { kind: "changed", path: path.data } }
    : { outcome: "failed", error: text };
};

const mapPairToChange = (request: {
  readonly status: string;
  readonly from: string;
  readonly to: string;
}): Result<HistoryPathChange, string> => {
  if (!RENAME_STATUS.test(request.status)) {
    return mapPathToChange(request.to);
  }
  const from = repoPathSchema.safeParse(request.from);
  const to = repoPathSchema.safeParse(request.to);
  if (!from.success) {
    return { outcome: "failed", error: request.from };
  }
  return to.success
    ? { outcome: "ok", value: { kind: "renamed", from: from.data, to: to.data } }
    : { outcome: "failed", error: request.to };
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
    ? { kind: "change", change: { outcome: "failed", error: "an entry with no path" } }
    : { kind: "change", change: mapPathToChange(groups.path) };
};

const mapListedToCommit = (request: {
  readonly text: string;
  readonly changes: readonly ListedEntry[];
}): Result<HistoryCommit, string> => {
  const commit = commitSchema.safeParse(request.text);
  if (!commit.success) {
    return {
      outcome: "failed",
      error: `git listed a commit that is not a commit name: ${request.text}`,
    };
  }
  const changes = request.changes.flatMap((entry) =>
    entry.kind === "change" ? [entry.change] : [],
  );
  const refused = changes.find((change) => change.outcome === "failed");
  if (refused !== undefined && refused.outcome === "failed") {
    return {
      outcome: "failed",
      error: `git listed a path that is not a repo path: ${refused.error}`,
    };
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
): Result<readonly HistoryCommit[], string> => {
  const [first] = entries;
  if (first !== undefined && first.kind !== "commit") {
    return { outcome: "failed", error: "git listed a change before any commit" };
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
}): Result<readonly HistoryCommit[], string> => {
  const matches = [...request.stdout.matchAll(HISTORY_ENTRY)];
  const consumed = matches.reduce((length, match) => length + match[0].length, 0);
  if (consumed !== request.stdout.length) {
    return {
      outcome: "failed",
      error: "git log did not return a complete NUL-separated name-status listing",
    };
  }
  return mapEntriesToCommits(matches.map(({ groups }) => mapMatchToEntry(groups ?? {})));
};

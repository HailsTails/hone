import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { BaseRequest } from "../../../domain/repository/base-request.ts";
import { createGitFailedAvailability } from "../../../domain/repository/git-failed-availability.ts";
import type { MeasuredBase, ResolvedBase } from "../../../domain/repository/resolved-base.ts";
import type {
  BaseRefusal,
  BaseRevisionRefusal,
  TargetRefusal,
} from "../../../domain/repository/target-refusal.ts";
import type { Result } from "../../../domain/result.ts";
import type { GitCommitPort } from "../../ports/git-commit-port.ts";

type Resolving = { readonly git: GitCommitPort; readonly repoRoot: AbsolutePath };

const createCommitBase = (
  request: Resolving & { readonly revision: string },
): Result<ResolvedBase, BaseRevisionRefusal> => {
  const { git, repoRoot, revision } = request;
  const commit = git.readCommit({ repoRoot, revision });
  if (commit.outcome === "failed") {
    return {
      outcome: "ok",
      value: {
        measured: "no",
        base: createGitFailedAvailability({ revision, failure: commit.error }),
      },
    };
  }
  const mergeBase = git.readMergeBase({ repoRoot, commit: commit.value });
  if (mergeBase.outcome === "failed") {
    return {
      outcome: "ok",
      value: {
        measured: "no",
        base: createGitFailedAvailability({ revision, failure: mergeBase.error }),
      },
    };
  }
  return mergeBase.value === commit.value
    ? { outcome: "ok", value: { measured: "yes", commit: commit.value, provenance: "in-history" } }
    : { outcome: "failed", error: { kind: "base-revision-outside-history", revision } };
};

export const createBranchPoint = (
  request: Resolving & { readonly target: string },
): Result<MeasuredBase, TargetRefusal> => {
  const { git, repoRoot, target } = request;
  const commit = git.readCommit({ repoRoot, revision: target });
  if (commit.outcome === "failed") {
    return { outcome: "failed", error: { kind: "target-unreadable", target } };
  }
  const mergeBase = git.readMergeBase({ repoRoot, commit: commit.value });
  return mergeBase.outcome === "failed"
    ? { outcome: "failed", error: { kind: "target-without-merge-base", target } }
    : {
        outcome: "ok",
        value: {
          measured: "yes",
          commit: mergeBase.value,
          provenance: "branch-point",
          target,
        },
      };
};

export const createResolvedBase = (
  request: Resolving & { readonly request: BaseRequest },
): Result<ResolvedBase, BaseRefusal> => {
  const base = request.request;
  switch (base.kind) {
    case "none":
      return { outcome: "ok", value: { measured: "no", base: { state: "not-given" } } };
    case "commit":
      return createCommitBase({ ...request, revision: base.revision });
    case "target":
      return createBranchPoint({ ...request, target: base.target });
  }
};

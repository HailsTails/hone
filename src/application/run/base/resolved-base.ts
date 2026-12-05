import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { BaseRequest } from "../../../domain/repository/base-request.ts";
import { createGitFailedAvailability } from "../../../domain/repository/git-failed-availability.ts";
import type { MeasuredBase, ResolvedBase } from "../../../domain/repository/resolved-base.ts";
import type { TargetRefusal } from "../../../domain/repository/target-refusal.ts";
import type { Result } from "../../../domain/result.ts";
import type { GitCommitPort } from "../../ports/git-commit-port.ts";

type Resolving = { readonly git: GitCommitPort; readonly repoRoot: AbsolutePath };

const createCommitBase = (request: Resolving & { readonly revision: string }): ResolvedBase => {
  const { git, repoRoot, revision } = request;
  const commit = git.readCommit({ repoRoot, revision });
  if (commit.outcome === "failed") {
    return {
      measured: "no",
      base: createGitFailedAvailability({ revision, failure: commit.error }),
    };
  }
  const mergeBase = git.readMergeBase({ repoRoot, commit: commit.value });
  if (mergeBase.outcome === "failed") {
    return {
      measured: "no",
      base: createGitFailedAvailability({ revision, failure: mergeBase.error }),
    };
  }
  return mergeBase.value === commit.value
    ? {
        measured: "yes",
        changesSince: commit.value,
        recordsAt: commit.value,
        provenance: "in-history",
      }
    : {
        measured: "yes",
        changesSince: mergeBase.value,
        recordsAt: commit.value,
        provenance: "outside-history",
      };
};

const createBranchPoint = (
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
          changesSince: mergeBase.value,
          recordsAt: mergeBase.value,
          provenance: "branch-point",
        },
      };
};

export const createResolvedBase = (
  request: Resolving & { readonly baseRequest: BaseRequest },
): Result<ResolvedBase, TargetRefusal> => {
  const { baseRequest } = request;
  switch (baseRequest.kind) {
    case "none":
      return { outcome: "ok", value: { measured: "no", base: { state: "not-given" } } };
    case "commit":
      return {
        outcome: "ok",
        value: createCommitBase({ ...request, revision: baseRequest.revision }),
      };
    case "target":
      return createBranchPoint({ ...request, target: baseRequest.target });
  }
};

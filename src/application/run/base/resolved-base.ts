import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import {
  type BaseRequest,
  mapRemoteToDefaultBranch,
} from "../../../domain/repository/base-request.ts";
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

type BranchPointRefusals = {
  readonly unreadable: TargetRefusal;
  readonly withoutMergeBase: TargetRefusal;
};

const createBranchPoint = (
  request: Resolving & { readonly target: string; readonly refusals: BranchPointRefusals },
): Result<MeasuredBase, TargetRefusal> => {
  const { git, repoRoot, target, refusals } = request;
  const commit = git.readCommit({ repoRoot, revision: target });
  if (commit.outcome === "failed") {
    return { outcome: "failed", error: refusals.unreadable };
  }
  const mergeBase = git.readMergeBase({ repoRoot, commit: commit.value });
  return mergeBase.outcome === "failed"
    ? { outcome: "failed", error: refusals.withoutMergeBase }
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
      return createBranchPoint({
        ...request,
        target: baseRequest.target,
        refusals: {
          unreadable: { kind: "target-unreadable", target: baseRequest.target },
          withoutMergeBase: { kind: "target-without-merge-base", target: baseRequest.target },
        },
      });
    case "default-branch":
      return createBranchPoint({
        ...request,
        target: mapRemoteToDefaultBranch(baseRequest),
        refusals: {
          unreadable: { kind: "default-branch-unreadable", remote: baseRequest.remote },
          withoutMergeBase: {
            kind: "default-branch-without-merge-base",
            remote: baseRequest.remote,
          },
        },
      });
  }
};

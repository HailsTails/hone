import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import {
  type BaseRequest,
  mapRemoteToDefaultBranch,
} from "../../../domain/repository/base-request.ts";
import type { BranchPointRefusal } from "../../../domain/repository/branch-point-refusal.ts";
import type { Commit } from "../../../domain/repository/commit-types.ts";
import {
  createGitFailedAvailability,
  mapGitFailureToFirstLine,
} from "../../../domain/repository/git-failed-availability.ts";
import type { GitFailure } from "../../../domain/repository/git-failure.ts";
import type { MergeBaseFailure } from "../../../domain/repository/merge-base-failure.ts";
import type { MeasuredBase, ResolvedBase } from "../../../domain/repository/resolved-base.ts";
import type { Result } from "../../../domain/result.ts";
import type { GitCommitPort } from "../../ports/git-commit-port.ts";

type Resolving = { readonly git: GitCommitPort; readonly repoRoot: AbsolutePath };

type MergeBaseReading = { readonly commit: Commit; readonly mergeBase: Commit };

type MergeBaseRefused =
  | { readonly step: "commit"; readonly failure: GitFailure }
  | { readonly step: "merge-base"; readonly failure: MergeBaseFailure };

const readMergeBaseWithHead = (
  request: Resolving & { readonly revision: string },
): Result<MergeBaseReading, MergeBaseRefused> => {
  const { git, repoRoot, revision } = request;
  const commit = git.readCommit({ repoRoot, revision });
  if (commit.outcome === "failed") {
    return { outcome: "failed", error: { step: "commit", failure: commit.error } };
  }
  const mergeBase = git.readMergeBase({ repoRoot, commit: commit.value });
  return mergeBase.outcome === "failed"
    ? { outcome: "failed", error: { step: "merge-base", failure: mergeBase.error } }
    : { outcome: "ok", value: { commit: commit.value, mergeBase: mergeBase.value } };
};

const mapRefusedToAvailability = (request: {
  readonly revision: string;
  readonly refused: MergeBaseRefused;
}): ResolvedBase => {
  const { revision } = request;
  const { failure } = request.refused;
  return failure.kind === "no-merge-base"
    ? { measured: "no", base: { state: "without-merge-base", revision } }
    : { measured: "no", base: createGitFailedAvailability({ revision, failure }) };
};

const createCommitBase = (request: Resolving & { readonly revision: string }): ResolvedBase => {
  const read = readMergeBaseWithHead(request);
  if (read.outcome === "failed") {
    return mapRefusedToAvailability({ revision: request.revision, refused: read.error });
  }
  const { commit, mergeBase } = read.value;
  return mergeBase === commit
    ? { measured: "yes", changesSince: commit, recordsAt: commit, provenance: "in-history" }
    : {
        measured: "yes",
        changesSince: mergeBase,
        recordsAt: commit,
        provenance: "outside-history",
      };
};

const createDefaultBranchPoint = (
  request: Resolving & { readonly remote: string },
): Result<MeasuredBase, BranchPointRefusal> => {
  const { remote } = request;
  const read = readMergeBaseWithHead({ ...request, revision: mapRemoteToDefaultBranch(request) });
  if (read.outcome === "ok") {
    const { mergeBase } = read.value;
    return {
      outcome: "ok",
      value: {
        measured: "yes",
        changesSince: mergeBase,
        recordsAt: mergeBase,
        provenance: "branch-point",
      },
    };
  }
  const { error } = read;
  if (error.step === "commit") {
    return { outcome: "failed", error: { kind: "default-branch-unreadable", remote } };
  }
  return error.failure.kind === "no-merge-base"
    ? { outcome: "failed", error: { kind: "default-branch-without-merge-base", remote } }
    : {
        outcome: "failed",
        error: {
          kind: "default-branch-git-failed",
          remote,
          gitMessage: mapGitFailureToFirstLine({ failure: error.failure }),
        },
      };
};

export const createResolvedBase = (
  request: Resolving & { readonly baseRequest: BaseRequest },
): Result<ResolvedBase, BranchPointRefusal> => {
  const { baseRequest } = request;
  switch (baseRequest.kind) {
    case "none":
      return { outcome: "ok", value: { measured: "no", base: { state: "not-given" } } };
    case "commit":
      return {
        outcome: "ok",
        value: createCommitBase({ ...request, revision: baseRequest.revision }),
      };
    case "default-branch":
      return createDefaultBranchPoint({ ...request, remote: baseRequest.remote });
  }
};

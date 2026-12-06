import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type {
  ResolutionRefusal,
  RevisionOutsideHistory,
} from "../../../domain/repository/base-refusal.ts";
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

const createCommitBase = (
  request: Resolving & { readonly revision: string },
): Result<ResolvedBase, RevisionOutsideHistory> => {
  const { revision } = request;
  const read = readMergeBaseWithHead(request);
  if (read.outcome === "failed") {
    return { outcome: "ok", value: mapRefusedToAvailability({ revision, refused: read.error }) };
  }
  const { commit, mergeBase } = read.value;
  return mergeBase === commit
    ? { outcome: "ok", value: { measured: "yes", commit, provenance: "in-history" } }
    : { outcome: "failed", error: { kind: "base-revision-outside-history", revision } };
};

type BranchPointFailure =
  | { readonly kind: "unreadable" }
  | { readonly kind: "without-merge-base" }
  | { readonly kind: "git-failed"; readonly gitMessage: string };

const mapRefusedToBranchPointFailure = (refused: MergeBaseRefused): BranchPointFailure => {
  if (refused.step === "commit") return { kind: "unreadable" };
  const { failure } = refused;
  return failure.kind === "no-merge-base"
    ? { kind: "without-merge-base" }
    : { kind: "git-failed", gitMessage: mapGitFailureToFirstLine({ failure }) };
};

const readBranchPoint = (
  request: Resolving & { readonly target: string },
): Result<MeasuredBase, BranchPointFailure> => {
  const read = readMergeBaseWithHead({ ...request, revision: request.target });
  if (read.outcome === "failed") {
    return { outcome: "failed", error: mapRefusedToBranchPointFailure(read.error) };
  }
  const { mergeBase } = read.value;
  return {
    outcome: "ok",
    value: {
      measured: "yes",
      commit: mergeBase,
      provenance: "branch-point",
      target: request.target,
    },
  };
};

const mapTargetFailureToRefusal = (request: {
  readonly target: string;
  readonly failure: BranchPointFailure;
}): BranchPointRefusal => {
  const { target, failure } = request;
  switch (failure.kind) {
    case "unreadable":
      return { kind: "target-unreadable", target };
    case "without-merge-base":
      return { kind: "target-without-merge-base", target };
    case "git-failed":
      return { kind: "target-git-failed", target, gitMessage: failure.gitMessage };
  }
};

const mapDefaultBranchFailureToRefusal = (request: {
  readonly remote: string;
  readonly failure: BranchPointFailure;
}): BranchPointRefusal => {
  const { remote, failure } = request;
  switch (failure.kind) {
    case "unreadable":
      return { kind: "default-branch-unreadable", remote };
    case "without-merge-base":
      return { kind: "default-branch-without-merge-base", remote };
    case "git-failed":
      return { kind: "default-branch-git-failed", remote, gitMessage: failure.gitMessage };
  }
};

const createTargetBranchPoint = (
  request: Resolving & { readonly target: string },
): Result<MeasuredBase, BranchPointRefusal> => {
  const point = readBranchPoint(request);
  return point.outcome === "ok"
    ? point
    : {
        outcome: "failed",
        error: mapTargetFailureToRefusal({ target: request.target, failure: point.error }),
      };
};

const createDefaultBranchPoint = (
  request: Resolving & { readonly remote: string },
): Result<MeasuredBase, BranchPointRefusal> => {
  const point = readBranchPoint({ ...request, target: mapRemoteToDefaultBranch(request) });
  return point.outcome === "ok"
    ? point
    : {
        outcome: "failed",
        error: mapDefaultBranchFailureToRefusal({ remote: request.remote, failure: point.error }),
      };
};

export const createResolvedBase = (
  request: Resolving & { readonly baseRequest: BaseRequest },
): Result<ResolvedBase, ResolutionRefusal> => {
  const { baseRequest } = request;
  switch (baseRequest.kind) {
    case "none":
      return { outcome: "ok", value: { measured: "no", base: { state: "not-given" } } };
    case "commit":
      return createCommitBase({ ...request, revision: baseRequest.revision });
    case "target":
      return createTargetBranchPoint({ ...request, target: baseRequest.target });
    case "default-branch":
      return createDefaultBranchPoint({ ...request, remote: baseRequest.remote });
  }
};

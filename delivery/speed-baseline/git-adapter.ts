import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import type { ExecutionPort } from "../../src/infrastructure/node/process/execution-port.ts";
import type { BaselineCheckoutPort } from "./baseline-checkout-port.ts";
import type { CommandFailure } from "./command-failure.ts";
import { mapExecutionToCommandResult } from "./command-result.ts";
import { mapCommitToCheckoutSegments, mapPlaceToSegments } from "./speed-baseline-places.ts";
import type { TargetCopyPort } from "./target-copy-port.ts";
import type { TargetTreePort } from "./target-tree-port.ts";

type WorktreeFailure =
  | { readonly kind: "command"; readonly command: CommandFailure }
  | { readonly kind: "unresolved"; readonly path: string };

const WORKTREE_PREFIX = "worktree ";

type CreateGit = (request: { readonly indexFile?: string }) => ExecutionPort<"captured", "none">;

const runGit = (request: {
  readonly git: ExecutionPort<"captured", "none">;
  readonly arguments: readonly string[];
  readonly cwd: AbsolutePath;
}): Result<string, CommandFailure> => {
  const run = mapExecutionToCommandResult({
    run: request.git.run({ arguments: request.arguments, cwd: request.cwd }),
  });
  return run.outcome === "failed" ? run : { outcome: "ok", value: run.value.stdout };
};

const readWorktreeDirectory = (request: {
  readonly git: ExecutionPort<"captured", "none">;
  readonly path: Pick<PathPort, "directoryOf" | "join" | "resolve">;
  readonly repository: AbsolutePath;
  readonly segments: readonly string[];
}): Result<AbsolutePath, WorktreeFailure> => {
  const commonDirectory = runGit({
    git: request.git,
    arguments: ["rev-parse", "--path-format=absolute", "--git-common-dir"],
    cwd: request.repository,
  });
  if (commonDirectory.outcome === "failed") {
    return { outcome: "failed", error: { kind: "command", command: commonDirectory.error } };
  }
  const directory = request.path.join({
    segments: [
      request.path.directoryOf({ path: commonDirectory.value.trim() }),
      ...request.segments,
    ],
  });
  const resolved = request.path.resolve({ path: directory });
  return resolved.outcome === "failed"
    ? { outcome: "failed", error: { kind: "unresolved", path: directory } }
    : resolved;
};

type Registration = "registered" | "unregistered";

const readRegistration = (request: {
  readonly git: ExecutionPort<"captured", "none">;
  readonly path: Pick<PathPort, "resolve">;
  readonly repository: AbsolutePath;
  readonly directory: AbsolutePath;
}): Result<Registration, CommandFailure> => {
  const listed = runGit({
    git: request.git,
    arguments: ["worktree", "list", "--porcelain", "-z"],
    cwd: request.repository,
  });
  if (listed.outcome === "failed") return listed;
  const registered = listed.value
    .split("\0")
    .filter((field) => field.startsWith(WORKTREE_PREFIX))
    .map((field) => request.path.resolve({ path: field.slice(WORKTREE_PREFIX.length) }))
    .some((resolved) => resolved.outcome === "ok" && resolved.value === request.directory);
  return { outcome: "ok", value: registered ? "registered" : "unregistered" };
};

const removeWorktree = (request: {
  readonly git: ExecutionPort<"captured", "none">;
  readonly path: Pick<PathPort, "resolve">;
  readonly repository: AbsolutePath;
  readonly directory: AbsolutePath;
}): Result<null, CommandFailure> => {
  const removed = runGit({
    git: request.git,
    arguments: ["worktree", "remove", "--force", request.directory],
    cwd: request.repository,
  });
  if (removed.outcome === "ok") return { outcome: "ok", value: null };
  const registration = readRegistration(request);
  return registration.outcome === "ok" && registration.value === "unregistered"
    ? { outcome: "ok", value: null }
    : removed;
};

export const createBaselineCheckoutPort = (options: {
  readonly git: ExecutionPort<"captured", "none">;
  readonly path: Pick<PathPort, "directoryOf" | "join" | "resolve">;
  readonly repository: AbsolutePath;
}): BaselineCheckoutPort => ({
  read: (request) => {
    const commit = runGit({
      git: options.git,
      arguments: ["rev-parse", "--verify", "--short", `${request.revision}^{commit}`],
      cwd: options.repository,
    });
    if (commit.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "baseline-unchecked-out", command: commit.error },
      };
    }
    const directory = readWorktreeDirectory({
      ...options,
      segments: mapCommitToCheckoutSegments({ commit: commit.value.trim() }),
    });
    if (directory.outcome === "ok") return directory;
    return directory.error.kind === "command"
      ? {
          outcome: "failed",
          error: { kind: "baseline-unchecked-out", command: directory.error.command },
        }
      : { outcome: "failed", error: { kind: "baseline-unresolved", path: directory.error.path } };
  },
  write: (request) => {
    const checkout = { ...options, directory: request.directory };
    const before = readRegistration(checkout);
    const added = runGit({
      git: options.git,
      arguments: ["worktree", "add", "--detach", request.directory, request.revision],
      cwd: options.repository,
    });
    if (added.outcome === "ok") return { outcome: "ok", value: null };
    if (before.outcome === "ok" && before.value === "unregistered") {
      const after = readRegistration(checkout);
      if (after.outcome === "ok" && after.value === "registered") {
        return {
          outcome: "failed",
          error: {
            kind: "baseline-checkout-left-registered",
            directory: request.directory,
            command: added.error,
          },
        };
      }
    }
    return { outcome: "failed", error: { kind: "baseline-unchecked-out", command: added.error } };
  },
  remove: (request) => {
    const removed = removeWorktree({ ...options, directory: request.directory });
    return removed.outcome === "failed"
      ? {
          outcome: "failed",
          error: {
            kind: "baseline-unremoved",
            directory: request.directory,
            command: removed.error,
          },
        }
      : { outcome: "ok", value: null };
  },
});

export const createTargetCopyPort = (options: {
  readonly git: ExecutionPort<"captured", "none">;
  readonly path: Pick<PathPort, "directoryOf" | "join" | "resolve">;
}): TargetCopyPort => ({
  read: (request) => {
    const directory = readWorktreeDirectory({
      ...options,
      repository: request.repo,
      segments: mapPlaceToSegments({ place: request.place }),
    });
    if (directory.outcome === "ok") return directory;
    return directory.error.kind === "command"
      ? { outcome: "failed", error: { kind: "target-uncopied", command: directory.error.command } }
      : {
          outcome: "failed",
          error: { kind: "target-copy-unresolved", path: directory.error.path },
        };
  },
  write: (request) => {
    const added = runGit({
      git: options.git,
      arguments: ["worktree", "add", "--detach", request.directory, "HEAD"],
      cwd: request.repo,
    });
    return added.outcome === "failed"
      ? { outcome: "failed", error: { kind: "target-uncopied", command: added.error } }
      : { outcome: "ok", value: null };
  },
  remove: (request) => {
    const removed = removeWorktree({
      ...options,
      repository: request.repo,
      directory: request.directory,
    });
    return removed.outcome === "failed"
      ? {
          outcome: "failed",
          error: {
            kind: "target-copy-unremoved",
            directory: request.directory,
            command: removed.error,
          },
        }
      : { outcome: "ok", value: null };
  },
});

const readTree = (request: {
  readonly createGit: CreateGit;
  readonly repo: AbsolutePath;
  readonly index: string;
  readonly excluded: readonly string[];
}): Result<string, CommandFailure> => {
  const indexGit = request.createGit({ indexFile: request.index });
  const run = (arguments_: readonly string[]): Result<string, CommandFailure> =>
    runGit({
      git: indexGit,
      arguments: ["-c", "core.splitIndex=false", ...arguments_],
      cwd: request.repo,
    });
  const head = run(["read-tree", "HEAD"]);
  if (head.outcome === "failed") return head;
  const added = run(["add", "--all"]);
  if (added.outcome === "failed") return added;
  const removed =
    request.excluded.length === 0
      ? added
      : run(["rm", "--cached", "-r", "-q", "--ignore-unmatch", "--", ...request.excluded]);
  if (removed.outcome === "failed") return removed;
  const tree = run(["write-tree"]);
  return tree.outcome === "failed" ? tree : { outcome: "ok", value: tree.value.trim() };
};

export const createTargetTreePort = (options: {
  readonly git: ExecutionPort<"captured", "none">;
  readonly createGit: CreateGit;
  readonly path: Pick<PathPort, "join">;
}): TargetTreePort => ({
  read: (request) => {
    const tree = readTree({
      createGit: options.createGit,
      repo: request.repo,
      index: options.path.join({ segments: [request.indexDirectory, "index"] }),
      excluded: request.excluded,
    });
    return tree.outcome === "failed"
      ? { outcome: "failed", error: { kind: "target-tree-unread", command: tree.error } }
      : tree;
  },
  write: (request) => {
    const written = runGit({
      git: options.git,
      arguments: ["read-tree", "-u", "--reset", request.tree],
      cwd: request.copy,
    });
    return written.outcome === "failed"
      ? { outcome: "failed", error: { kind: "target-tree-unwritten", command: written.error } }
      : { outcome: "ok", value: null };
  },
});
